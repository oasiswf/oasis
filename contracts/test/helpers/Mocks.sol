// SPDX-License-Identifier: MIT
pragma solidity ^0.8.26;

import {ERC20} from "@openzeppelin/contracts/token/ERC20/ERC20.sol";
import {OasisPool} from "../../src/OasisPool.sol";

contract MockERC20 is ERC20 {
    constructor() ERC20("Mock USD", "mUSD") {}

    function mint(address to, uint256 amount) external {
        _mint(to, amount);
    }
}

/// @dev Burns 1% of every transfer to emulate fee-on-transfer tokens.
contract FeeOnTransferToken is ERC20 {
    constructor() ERC20("Fee Token", "FEE") {}

    function mint(address to, uint256 amount) external {
        _mint(to, amount);
    }

    function _update(address from, address to, uint256 value) internal override {
        if (from != address(0) && to != address(0)) {
            uint256 fee = value / 100;
            super._update(from, address(0), fee);
            super._update(from, to, value - fee);
        } else {
            super._update(from, to, value);
        }
    }
}

/// @dev Attempts to re-enter `claimRefund` while receiving a refund.
contract ReentrantRefunder {
    OasisPool public immutable pool;
    uint256 public reentryAttempts;
    bool public reentrySucceeded;

    constructor(OasisPool pool_) {
        pool = pool_;
    }

    function contribute() external payable {
        pool.contribute{value: msg.value}();
    }

    function refund() external {
        pool.claimRefund();
    }

    receive() external payable {
        if (reentryAttempts == 0) {
            reentryAttempts += 1;
            try pool.claimRefund() {
                reentrySucceeded = true;
            } catch {}
        }
    }
}

/// @dev Attempts to re-enter `contribute` while the treasury receives the finalized funds.
contract ReentrantTreasury {
    OasisPool public pool;
    bool public reentrySucceeded;

    function setPool(OasisPool pool_) external {
        pool = pool_;
    }

    receive() external payable {
        if (address(pool) != address(0)) {
            try pool.contribute{value: 0.1 ether}() {
                reentrySucceeded = true;
            } catch {}
        }
    }
}
