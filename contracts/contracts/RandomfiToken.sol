// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;

import "@openzeppelin/contracts/token/ERC20/ERC20.sol";
import "@openzeppelin/contracts/access/Ownable.sol";
import "@openzeppelin/contracts/utils/cryptography/EIP712.sol";
import "@openzeppelin/contracts/utils/cryptography/ECDSA.sol";
import "@openzeppelin/contracts/utils/ReentrancyGuard.sol";

/**
 * @title RandomfiToken (RFI)
 * @notice Standard ERC-20 utility token for Randomfi on Base.
 *         Supports two ways to obtain RFI:
 *         1. Hybrid off-chain -> on-chain withdrawal via EIP-712 signed vouchers (`claimWithSignature`),
 *            allowing players to play gas-free using Randomfi DB points and bridge to their wallet anytime.
 *         2. Direct on-chain daily faucet (`claimDailyFaucet`) for pure on-chain usage.
 */
contract RandomfiToken is ERC20, Ownable, EIP712, ReentrancyGuard {
    bytes32 public constant CLAIM_TYPEHASH =
        keccak256("Claim(address recipient,uint256 amount,uint256 nonce,uint256 deadline)");

    uint256 public faucetAmount;
    uint256 public faucetCooldown;
    address public claimSigner;

    mapping(address => uint256) public lastFaucetClaim;
    mapping(uint256 => bool) public usedNonces;

    event FaucetClaimed(address indexed user, uint256 amount, uint256 nextClaimTime);
    event FaucetConfigUpdated(uint256 faucetAmount, uint256 faucetCooldown);
    event ClaimSignerUpdated(address indexed oldSigner, address indexed newSigner);
    event TokensClaimed(address indexed recipient, uint256 amount, uint256 indexed nonce);

    error FaucetCooldownActive(uint256 nextClaimTime);
    error InvalidFaucetConfig();
    error InvalidSigner();
    error InvalidClaimAmount();
    error VoucherExpired();
    error NonceAlreadyUsed();
    error InvalidSignature();

    constructor(
        uint256 _faucetAmount,
        uint256 _faucetCooldown,
        address _claimSigner
    ) ERC20("Randomfi Token", "RFI") Ownable(msg.sender) EIP712("RandomfiToken", "1") {
        if (_faucetAmount == 0 || _faucetCooldown < 60) revert InvalidFaucetConfig();
        if (_claimSigner == address(0)) revert InvalidSigner();
        faucetAmount = _faucetAmount;
        faucetCooldown = _faucetCooldown;
        claimSigner = _claimSigner;
    }

    /**
     * @notice Claim RFI tokens from Randomfi DB to the caller's on-chain wallet using an
     *         EIP-712 voucher signed by the Randomfi backend (`claimSigner`).
     *         Caller pays Base L2 gas; backend pays 0 gas.
     */
    function claimWithSignature(
        uint256 amount,
        uint256 nonce,
        uint256 deadline,
        bytes calldata signature
    ) external nonReentrant {
        if (amount == 0) revert InvalidClaimAmount();
        if (block.timestamp > deadline) revert VoucherExpired();
        if (usedNonces[nonce]) revert NonceAlreadyUsed();

        bytes32 structHash = keccak256(
            abi.encode(CLAIM_TYPEHASH, msg.sender, amount, nonce, deadline)
        );
        bytes32 digest = _hashTypedDataV4(structHash);
        address recovered = ECDSA.recover(digest, signature);
        if (recovered != claimSigner) revert InvalidSignature();

        usedNonces[nonce] = true;
        _mint(msg.sender, amount);

        emit TokensClaimed(msg.sender, amount, nonce);
    }

    /**
     * @notice Direct on-chain daily faucet (optional standalone on-chain entry).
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

    function setClaimSigner(address _newSigner) external onlyOwner {
        if (_newSigner == address(0)) revert InvalidSigner();
        address old = claimSigner;
        claimSigner = _newSigner;
        emit ClaimSignerUpdated(old, _newSigner);
    }

    function updateFaucetConfig(uint256 _faucetAmount, uint256 _faucetCooldown) external onlyOwner {
        if (_faucetAmount == 0 || _faucetCooldown < 60) revert InvalidFaucetConfig();
        faucetAmount = _faucetAmount;
        faucetCooldown = _faucetCooldown;
        emit FaucetConfigUpdated(_faucetAmount, _faucetCooldown);
    }
}
