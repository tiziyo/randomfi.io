// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;

import "@openzeppelin/contracts/token/ERC20/ERC20.sol";
import "@openzeppelin/contracts/access/Ownable.sol";

/**
 * @title RandomfiToken (RFI)
 * @notice Standard ERC-20 utility token for Randomfi on Base.
 *         Includes a built-in free daily faucet so anyone can claim RFI and play without buying ETH.
 */
contract RandomfiToken is ERC20, Ownable {
    uint256 public faucetAmount;
    uint256 public faucetCooldown;

    mapping(address => uint256) public lastFaucetClaim;

    event FaucetClaimed(address indexed user, uint256 amount, uint256 nextClaimTime);
    event FaucetConfigUpdated(uint256 faucetAmount, uint256 faucetCooldown);

    error FaucetCooldownActive(uint256 nextClaimTime);
    error InvalidFaucetConfig();

    constructor(
        uint256 _faucetAmount,
        uint256 _faucetCooldown
    ) ERC20("Randomfi Token", "RFI") Ownable(msg.sender) {
        if (_faucetAmount == 0 || _faucetCooldown < 60) revert InvalidFaucetConfig();
        faucetAmount = _faucetAmount;
        faucetCooldown = _faucetCooldown;
    }

    /**
     * @notice Claim free RFI tokens once per cooldown period (default: 100 RFI / 24h).
     */
    function claimDailyFaucet() external {
        uint256 nextTime = nextFaucetTime(msg.sender);
        if (block.timestamp < nextTime) {
            revert FaucetCooldownActive(nextTime);
        }

        lastFaucetClaim[msg.sender] = block.timestamp;
        _mint(msg.sender, faucetAmount);

        emit FaucetClaimed(msg.sender, faucetAmount, block.timestamp + faucetCooldown);
    }

    function nextFaucetTime(address user) public view returns (uint256) {
        uint256 last = lastFaucetClaim[user];
        if (last == 0) return 0;
        return last + faucetCooldown;
    }

    function canClaimFaucet(address user) external view returns (bool) {
        return block.timestamp >= nextFaucetTime(user);
    }

    function updateFaucetConfig(uint256 _faucetAmount, uint256 _faucetCooldown) external onlyOwner {
        if (_faucetAmount == 0 || _faucetCooldown < 60) revert InvalidFaucetConfig();
        faucetAmount = _faucetAmount;
        faucetCooldown = _faucetCooldown;
        emit FaucetConfigUpdated(_faucetAmount, _faucetCooldown);
    }
}
