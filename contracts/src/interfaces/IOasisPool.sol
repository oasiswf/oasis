// SPDX-License-Identifier: MIT
pragma solidity ^0.8.26;

/// @title IOasisPool
/// @notice Interface for a single Oasis fractional real-world-asset pool on Elysium.
interface IOasisPool {
    /// @notice Persisted lifecycle state controlled by the pool operator.
    enum State {
        Active,
        Finalized,
        Cancelled
    }

    /// @notice Derived, time-aware phase used by frontends and indexers.
    /// @dev Upcoming  - before `startTime`
    ///      Live      - accepting contributions
    ///      Funded    - target reached, awaiting operator finalization
    ///      Expired   - ended underfunded, or funded but not finalized before the settlement deadline
    ///                  (contributors can self-refund without operator action)
    ///      Finalized - funds released to the treasury for asset settlement
    ///      Cancelled - operator cancelled, contributors can refund
    enum Phase {
        Upcoming,
        Live,
        Funded,
        Expired,
        Finalized,
        Cancelled
    }

    /// @notice Immutable configuration supplied at pool creation.
    struct PoolConfig {
        bytes32 assetId;
        string name;
        /// @dev address(0) means the native gas asset (HYPE on Elysium).
        address contributionToken;
        uint256 poolTarget;
        uint256 minContribution;
        /// @dev Per-wallet cap. Zero means no per-wallet cap (pool target still applies).
        uint256 maxContribution;
        uint64 startTime;
        uint64 endTime;
        /// @dev Seconds after `endTime` within which a funded pool must be finalized.
        uint64 settlementWindow;
        /// @dev Settlement destination. Should be a Safe multisig.
        address treasury;
        /// @dev Whether holders may move a position to another address (e.g. a fresh, quantum-safer
        ///      wallet). Immutable per pool — transferability can have legal implications.
        bool positionMigration;
    }

    event Contribution(address indexed contributor, uint256 amount);
    event PoolFinalized(uint256 totalContributed);
    event PoolCancelled();
    event RefundClaimed(address indexed contributor, uint256 amount);
    event PositionMigrated(address indexed from, address indexed to, uint256 amount, bool shielded);

    error InvalidConfig(string reason);
    error PoolNotActive();
    error PoolNotStarted();
    error PoolEnded();
    error PoolFullyFunded();
    error ZeroContribution();
    error BelowMinimum(uint256 minimum);
    error CapExceeded(uint256 remaining);
    error WalletCapExceeded(uint256 remainingForWallet);
    error NativeNotAccepted();
    error TokenNotAccepted();
    error NotFullyFunded();
    error SettlementDeadlinePassed();
    error RefundsUnavailable();
    error NothingToRefund();
    error MigrationDisabled();
    error InvalidMigrationTarget();
    error NothingToMigrate();

    function contribute() external payable;
    function contributeToken(uint256 amount) external;
    function finalize() external;
    function cancel() external;
    function claimRefund() external;
    function migratePosition(address to) external;

    function assetId() external view returns (bytes32);
    function name() external view returns (string memory);
    function contributionToken() external view returns (address);
    function poolTarget() external view returns (uint256);
    function minContribution() external view returns (uint256);
    function maxContribution() external view returns (uint256);
    function startTime() external view returns (uint64);
    function endTime() external view returns (uint64);
    function settlementDeadline() external view returns (uint64);
    function treasury() external view returns (address);
    function state() external view returns (State);
    function phase() external view returns (Phase);
    function totalContributed() external view returns (uint256);
    function totalRefunded() external view returns (uint256);
    function finalizedTotal() external view returns (uint256);
    function contributorCount() external view returns (uint256);
    function contributionOf(address account) external view returns (uint256);
    function remainingCapacity() external view returns (uint256);
    function refundsAvailable() external view returns (bool);
    function shareOf(address account) external view returns (uint256 wad);
    function positionMigration() external view returns (bool);
}
