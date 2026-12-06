# TakTak — Contrato `WhaTakaMiningRewards` Seguro (para token TTC ya lanzado)

Este contrato reemplaza la versión prototipo de `whataka.txt` para conectarse de forma segura a tu **token TTC ya desplegado**:

- **`Ownable2Step`** (OpenZeppelin): evita perder el control por un error al transferir la propiedad. Usa un **multisig (Safe)** como `owner`.
- **`Pausable`**: permite congelar pagos de inmediato si se detectan reportes falsos o anomalías.
- **`ReentrancyGuard` + `SafeERC20`**: protege cada transferencia contra reentrancia y tokens no estándar.
- **Límites por reporte y tope diario (`maxRewardPerReport` y `dailyCap`)**: impide que un fallo o clave filtrada vacíe la bóveda de una sola vez.
- **Rescate de emergencia (`rescueTokens`)**: permite recuperar TTC si migras a una nueva versión del contrato.

```solidity
// SPDX-License-Identifier: MIT
pragma solidity ^0.8.20;

import "@openzeppelin/contracts/access/Ownable2Step.sol";
import "@openzeppelin/contracts/utils/Pausable.sol";
import "@openzeppelin/contracts/utils/ReentrancyGuard.sol";
import "@openzeppelin/contracts/token/ERC20/IERC20.sol";
import "@openzeppelin/contracts/token/ERC20/utils/SafeERC20.sol";

contract WhaTakaMiningRewards is Ownable2Step, Pausable, ReentrancyGuard {
    using SafeERC20 for IERC20;

    IERC20 public immutable ttcToken;
    address public rewardSigner; // Backend / Oráculo autorizado (separado del owner multisig)

    uint256 public relayWeight = 5;
    uint256 public storeWeight = 8;
    uint256 public uptimeWeight = 1;
    uint256 public callWeight = 10;
    uint256 public reputationWeight = 3;
    uint256 public rewardFactor = 1e15;

    uint256 public maxRewardPerReport = 500 * 1e18; // Tope máximo por reporte
    uint256 public dailyCap = 10_000 * 1e18;          // Tope máximo diario global
    uint256 public currentDay;
    uint256 public mintedToday;

    mapping(bytes32 => bool) public processedReports;

    event RewardPaid(address indexed user, uint256 amount, bytes32 indexed reportHash);
    event SignerUpdated(address indexed newSigner);
    event CapsUpdated(uint256 maxPerReport, uint256 newDailyCap);
    event TokensRescued(address indexed to, uint256 amount);

    modifier onlySignerOrOwner() {
        require(msg.sender == rewardSigner || msg.sender == owner(), "No autorizado");
        _;
    }

    constructor(
        address _ttcToken,
        address _initialOwner,
        address _rewardSigner
    ) Ownable(_initialOwner) {
        require(_ttcToken != address(0), "Token invalido");
        require(_rewardSigner != address(0), "Signer invalido");
        ttcToken = IERC20(_ttcToken);
        rewardSigner = _rewardSigner;
        currentDay = block.timestamp / 1 days;
    }

    function payReward(
        address user,
        bytes32 reportHash,
        uint256 relayUnits,
        uint256 storeUnits,
        uint256 uptimeUnits,
        uint256 callUnits,
        uint256 reputationUnits
    ) external onlySignerOrOwner whenNotPaused nonReentrant {
        require(user != address(0), "Usuario invalido");
        require(reportHash != bytes32(0), "Hash invalido");
        require(!processedReports[reportHash], "Reporte ya procesado");

        uint256 today = block.timestamp / 1 days;
        if (today > currentDay) {
            currentDay = today;
            mintedToday = 0;
        }

        uint256 score =
            relayUnits * relayWeight +
            storeUnits * storeWeight +
            uptimeUnits * uptimeWeight +
            callUnits * callWeight +
            reputationUnits * reputationWeight;

        uint256 rewardAmount = score * rewardFactor;
        require(rewardAmount > 0, "Monto cero");
        require(rewardAmount <= maxRewardPerReport, "Excede tope por reporte");
        require(mintedToday + rewardAmount <= dailyCap, "Excede tope diario");
        require(ttcToken.balanceOf(address(this)) >= rewardAmount, "Saldo insuficiente en boveda");

        processedReports[reportHash] = true;
        mintedToday += rewardAmount;

        ttcToken.safeTransfer(user, rewardAmount);
        emit RewardPaid(user, rewardAmount, reportHash);
    }

    function setRewardSigner(address _newSigner) external onlyOwner {
        require(_newSigner != address(0), "Signer invalido");
        rewardSigner = _newSigner;
        emit SignerUpdated(_newSigner);
    }

    function setCaps(uint256 _maxPerReport, uint256 _dailyCap) external onlyOwner {
        maxRewardPerReport = _maxPerReport;
        dailyCap = _dailyCap;
        emit CapsUpdated(_maxPerReport, _dailyCap);
    }

    function pause() external onlyOwner { _pause(); }
    function unpause() external onlyOwner { _unpause(); }

    function rescueTokens(address to, uint256 amount) external onlyOwner {
        require(to != address(0), "Destino invalido");
        ttcToken.safeTransfer(to, amount);
        emit TokensRescued(to, amount);
    }
}
```
