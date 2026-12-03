// SPDX-License-Identifier: MIT
pragma solidity ^0.8.26;

import {AccessControl} from "@openzeppelin/contracts/access/AccessControl.sol";
import {Pausable} from "@openzeppelin/contracts/utils/Pausable.sol";
import {ReentrancyGuard} from "@openzeppelin/contracts/utils/ReentrancyGuard.sol";
import {Address} from "@openzeppelin/contracts/utils/Address.sol";
import {IERC20} from "@openzeppelin/contracts/token/ERC20/IERC20.sol";
import {SafeERC20} from "@openzeppelin/contracts/token/ERC20/utils/SafeERC20.sol";
import {IOasisPool} from "./interfaces/IOasisPool.sol";
import {QuantumShield} from "./pq/QuantumShield.sol";
import {WotsPlus} from "./pq/WotsPlus.sol";

/// @title OasisPool
/// @notice Holds contributions for one curated real-world asset until the pool is either
///         finalized (funds released to the settlement treasury) or cancelled / expired
///         (contributors reclaim their contribution with `claimRefund`).
/// @dev Deliberately simple: no upgradeability, no delegatecall, no arbitrary calls.
///      Contributions are only accepted through `contribute` / `contributeToken`; there is no
///      `receive` or `fallback`, so plain transfers to the pool revert.
///      Refunds are intentionally NOT pausable: the operator can never block contributors from
///      exiting a cancelled or expired pool.
///      Quantum Shield: holders may bind their position to a hash-based key chain (see
///      QuantumShield). Shielded positions can only be refunded or moved with a WOTS+ signature.
contract OasisPool is IOasisPool, AccessControl, Pausable, ReentrancyGuard, QuantumShield {
    using SafeERC20 for IERC20;

    bytes32 public constant OPERATOR_ROLE = keccak256("OPERATOR_ROLE");
    bytes32 public constant PAUSER_ROLE = keccak256("PAUSER_ROLE");

    bytes32 public immutable override assetId;
    address public immutable override contributionToken;
    uint256 public immutable override poolTarget;
    uint256 public immutable override minContribution;
    uint256 public immutable override maxContribution;
    uint64 public immutable override startTime;
    uint64 public immutable override endTime;
    uint64 public immutable override settlementDeadline;
    address public immutable override treasury;
    bool public immutable override positionMigration;

    string public override name;

    State public override state;
    uint256 public override totalContributed;
    uint256 public override totalRefunded;
    uint256 public override finalizedTotal;
    uint256 public override contributorCount;

    mapping(address account => uint256 amount) public override contributionOf;

    constructor(PoolConfig memory cfg, address admin) {
        if (admin == address(0)) revert InvalidConfig("admin");
        if (cfg.treasury == address(0)) revert InvalidConfig("treasury");
        if (bytes(cfg.name).length == 0) revert InvalidConfig("name");
        if (cfg.poolTarget == 0) revert InvalidConfig("target");
        if (cfg.minContribution == 0 || cfg.minContribution > cfg.poolTarget) {
            revert InvalidConfig("minimum");
        }
        if (cfg.maxContribution != 0 && cfg.maxContribution < cfg.minContribution) {
            revert InvalidConfig("maximum");
        }
        if (cfg.startTime >= cfg.endTime) revert InvalidConfig("window");
        if (cfg.settlementWindow == 0) revert InvalidConfig("settlement");

        assetId = cfg.assetId;
        name = cfg.name;
        contributionToken = cfg.contributionToken;
        poolTarget = cfg.poolTarget;
        minContribution = cfg.minContribution;
        maxContribution = cfg.maxContribution;
        startTime = cfg.startTime;
        endTime = cfg.endTime;
        settlementDeadline = cfg.endTime + cfg.settlementWindow;
        treasury = cfg.treasury;
        positionMigration = cfg.positionMigration;

        _grantRole(DEFAULT_ADMIN_ROLE, admin);
        _grantRole(OPERATOR_ROLE, admin);
        _grantRole(PAUSER_ROLE, admin);
    }

    // ---------------------------------------------------------------------
    // Contributions
    // ---------------------------------------------------------------------

    /// @inheritdoc IOasisPool
    function contribute() external payable override nonReentrant whenNotPaused {
        if (contributionToken != address(0)) revert NativeNotAccepted();
        _recordContribution(msg.sender, msg.value);
    }

    /// @inheritdoc IOasisPool
    /// @dev Records the amount actually received, so fee-on-transfer tokens cannot inflate positions.
    function contributeToken(uint256 amount) external override nonReentrant whenNotPaused {
        if (contributionToken == address(0)) revert TokenNotAccepted();
        if (amount == 0) revert ZeroContribution();
        IERC20 token = IERC20(contributionToken);
        uint256 balanceBefore = token.balanceOf(address(this));
        token.safeTransferFrom(msg.sender, address(this), amount);
        uint256 received = token.balanceOf(address(this)) - balanceBefore;
        _recordContribution(msg.sender, received);
    }

    function _recordContribution(address account, uint256 amount) private {
        if (state != State.Active) revert PoolNotActive();
        if (block.timestamp < startTime) revert PoolNotStarted();
        if (block.timestamp >= endTime) revert PoolEnded();
        if (amount == 0) revert ZeroContribution();

        uint256 remaining = poolTarget - totalContributed;
        if (remaining == 0) revert PoolFullyFunded();
        if (amount > remaining) revert CapExceeded(remaining);
        // The final contribution may be smaller than the minimum if it exactly fills the pool,
        // otherwise a pool could become impossible to complete.
        if (amount < minContribution && amount != remaining) revert BelowMinimum(minContribution);

        uint256 previous = contributionOf[account];
        uint256 updated = previous + amount;
        if (maxContribution != 0 && updated > maxContribution) {
            revert WalletCapExceeded(maxContribution - previous);
        }

        if (previous == 0) contributorCount += 1;
        contributionOf[account] = updated;
        totalContributed += amount;

        emit Contribution(account, amount);
    }

    // ---------------------------------------------------------------------
    // Operator lifecycle
    // ---------------------------------------------------------------------

    /// @inheritdoc IOasisPool
    /// @notice Releases a fully funded pool to the settlement treasury.
    function finalize() external override onlyRole(OPERATOR_ROLE) nonReentrant whenNotPaused {
        if (state != State.Active) revert PoolNotActive();
        if (totalContributed != poolTarget) revert NotFullyFunded();
        if (block.timestamp >= settlementDeadline) revert SettlementDeadlinePassed();

        state = State.Finalized;
        uint256 amount = totalContributed;
        finalizedTotal = amount;

        emit PoolFinalized(amount);
        _payout(treasury, amount);
    }

    /// @inheritdoc IOasisPool
    /// @notice Cancels the pool. Every contributor can then reclaim their contribution.
    function cancel() external override onlyRole(OPERATOR_ROLE) {
        if (state != State.Active) revert PoolNotActive();
        state = State.Cancelled;
        emit PoolCancelled();
    }

    function pause() external onlyRole(PAUSER_ROLE) {
        _pause();
    }

    function unpause() external onlyRole(PAUSER_ROLE) {
        _unpause();
    }

    // ---------------------------------------------------------------------
    // Refunds
    // ---------------------------------------------------------------------

    /// @inheritdoc IOasisPool
    /// @dev Shielded positions must use `claimRefundShielded`.
    function claimRefund() external override nonReentrant {
        if (isShielded(msg.sender)) revert PositionShielded();
        _refund(msg.sender, msg.sender);
    }

    /// @notice Refund a shielded position with a quantum signature. Callable by anyone (any wallet
    ///         or relayer); funds go to `to`, which is bound inside the signed message.
    function claimRefundShielded(address account, address to, WotsPlus.Proof calldata proof)
        external
        nonReentrant
    {
        if (to == address(0)) revert InvalidMigrationTarget();
        if (!refundsAvailable()) revert RefundsUnavailable();
        if (contributionOf[account] == 0) revert NothingToRefund();
        _consumeQuantumSignature(QuantumAction.Refund, account, to, bytes32(0), proof);
        _refund(account, to);
    }

    function _refund(address account, address to) private {
        if (!refundsAvailable()) revert RefundsUnavailable();
        uint256 amount = contributionOf[account];
        if (amount == 0) revert NothingToRefund();

        contributionOf[account] = 0;
        totalContributed -= amount;
        totalRefunded += amount;
        contributorCount -= 1;

        emit RefundClaimed(account, amount);
        _payout(to, amount);
    }

    // ---------------------------------------------------------------------
    // Position migration (e.g. to a fresh or quantum-safer wallet)
    // ---------------------------------------------------------------------

    /// @inheritdoc IOasisPool
    /// @notice Move the caller's entire, unshielded position to a fresh address.
    function migratePosition(address to) external override nonReentrant {
        if (isShielded(msg.sender)) revert PositionShielded();
        _migrate(msg.sender, to, false);
    }

    /// @notice Move a shielded position with a quantum signature. The shield moves with it.
    function migratePositionShielded(address account, address to, WotsPlus.Proof calldata proof)
        external
        nonReentrant
    {
        if (!positionMigration) revert MigrationDisabled();
        _consumeQuantumSignature(QuantumAction.Migrate, account, to, bytes32(0), proof);
        _migrate(account, to, true);
    }

    function _migrate(address from, address to, bool shielded) private {
        if (!positionMigration) revert MigrationDisabled();
        if (to == address(0) || to == from) revert InvalidMigrationTarget();
        // Destination must be fresh: no position and no shield of its own.
        if (contributionOf[to] != 0 || isShielded(to)) revert InvalidMigrationTarget();
        uint256 amount = contributionOf[from];
        if (amount == 0) revert NothingToMigrate();

        contributionOf[from] = 0;
        contributionOf[to] = amount;
        if (shielded) _moveShield(from, to);

        emit PositionMigrated(from, to, amount, shielded);
    }

    // ---------------------------------------------------------------------
    // Views
    // ---------------------------------------------------------------------

    /// @inheritdoc IOasisPool
    function phase() public view override returns (Phase) {
        if (state == State.Cancelled) return Phase.Cancelled;
        if (state == State.Finalized) return Phase.Finalized;
        if (totalContributed == poolTarget) {
            return block.timestamp >= settlementDeadline ? Phase.Expired : Phase.Funded;
        }
        if (block.timestamp < startTime) return Phase.Upcoming;
        if (block.timestamp >= endTime) return Phase.Expired;
        return Phase.Live;
    }

    /// @inheritdoc IOasisPool
    function refundsAvailable() public view override returns (bool) {
        Phase p = phase();
        return p == Phase.Cancelled || p == Phase.Expired;
    }

    /// @inheritdoc IOasisPool
    function remainingCapacity() external view override returns (uint256) {
        if (state != State.Active) return 0;
        return poolTarget - totalContributed;
    }

    /// @inheritdoc IOasisPool
    /// @return wad The account's share of the pool, scaled by 1e18 (1e18 = 100%).
    function shareOf(address account) external view override returns (uint256 wad) {
        uint256 denominator = state == State.Finalized ? finalizedTotal : totalContributed;
        if (denominator == 0) return 0;
        return (contributionOf[account] * 1e18) / denominator;
    }

    // ---------------------------------------------------------------------
    // Internal
    // ---------------------------------------------------------------------

    function _payout(address to, uint256 amount) private {
        if (contributionToken == address(0)) {
            Address.sendValue(payable(to), amount);
        } else {
            IERC20(contributionToken).safeTransfer(to, amount);
        }
    }
}
