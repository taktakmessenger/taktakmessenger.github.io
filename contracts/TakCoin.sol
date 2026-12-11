// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;

/**
 * TakCoin (TKC) — la moneda del ecosistema TakTak.
 *
 * Es un ERC-20 de suministro FIJO. Todo el suministro se acuña una sola vez en
 * el constructor y va al fondo de recompensas del propio contrato: no hay
 * `mint` posterior, así que la oferta nunca se diluye.
 *
 * Tres usos, todos pagados del fondo (el contrato nunca confía en el cliente):
 *
 *  1. `claimMiningReward` — el minado por ver vídeos. El backend (oráculo) firma
 *     un "vale" con las unidades verificadas en servidor; el contrato comprueba
 *     la firma con `ecrecover` antes de pagar. El importe sale del fondo, no de
 *     un saldo del usuario, así que minar no infla la oferta: la mueve del fondo
 *     a la wallet del minero.
 *
 *  2. `burn` (heredado de ERC20Burnable) — quema de monedas, la palanca
 *     deflacionaria. Quien quema destruye saldo propio; el admin quema su 40%
 *     de los regalos para que la oferta neta baje con el uso.
 *
 *  3. `rewardPool()` / `rewardFor()` — vistas para que cualquiera pueda auditar
 *     cuánto queda por repartir y cuánto vale un informe antes de cobrarlo.
 *
 * Regla de oro: el contrato NUNCA acepta las unidades que dice el cliente. Solo
 * paga si el digest reconstruido con SUS propios datos (chainId, dirección del
 * contrato, usuario, hash del informe, unidades y deadline) coincide con la
 * firma del oráculo. Un `reportHash` solo se puede cobrar una vez (anti-replay).
 */
contract TakCoin {
    // --- Metadatos ERC-20 ---
    string public constant name = "TakCoin";
    string public constant symbol = "TKC";
    uint8 public constant decimals = 18;

    uint256 public constant MAX_SUPPLY = 100_000_000 ether;

    // Pesos de minado. Tienen que ser IDÉNTICOS en el contrato, en el backend y
    // en el frontend: el score se calcula igual en los tres sitios.
    uint256 public constant W_RELAY = 5;
    uint256 public constant W_STORE = 8;
    uint256 public constant W_UPTIME = 1;
    uint256 public constant W_CALL = 10;
    uint256 public constant W_REPUTATION = 3;

    // Oráculo que firma los vales de minado. Es una dirección pública; la clave
    // privada vive SOLO en el servidor.
    address public immutable reportSigner;

    // Tamaño del bloque de halving, en segundos (p. ej. 365 días). Cada bloque
    // completo reduce a la mitad lo que paga un informe.
    uint256 public immutable halvingInterval;
    // Momento del despliegue: primer bloque de halving.
    uint256 public immutable deployedAt;

    // Recompensa de un informe con score 1e18, en wei de TKC. Con 1e15, un punto
    // de score paga 0,001 TKC.
    uint256 public immutable rewardFactor;

    // Cuota de mantenimiento sobre cada cobro, en puntos básicos (100 = 1 %). Va
    // a `treasury` en el mismo instante del cobro, y es pública: la app la enseña
    // al usuario antes de que firme. Con 0 no se cobra nada.
    uint16 public immutable maintenanceBps;

    // Destino de la cuota de mantenimiento.
    address public immutable treasury;

    // Tope de pago por cobro, en wei de TKC. Acota lo que puede sacar un solo
    // vale: ni un error del oráculo ni su clave robada vacían el fondo en una
    // transacción.
    uint256 public immutable maxRewardPerClaim;

    // Segundos de espera entre dos cobros de la misma wallet.
    uint256 public immutable claimCooldown;

    // Saldo acumulado para recompensas de minado. Es la única fuente de la que
    // sale `claimMiningReward`, así que el pago siempre está respaldado.
    uint256 public rewardPool;

    // Oferta en circulación. Nace en el constructor y solo BAJA (al quemar):
    // nunca se acuña después, así que es deflacionaria por construcción.
    uint256 public totalSupply;

    mapping(address => uint256) public balanceOf;
    mapping(address => mapping(address => uint256)) public allowance;
    // Informes ya cobrados. Un `reportHash` aquí no se vuelve a pagar.
    mapping(bytes32 => bool) public usedReport;
    // Momento del último cobro de cada wallet, para la espera entre cobros.
    mapping(address => uint256) public lastClaimAt;

    event Transfer(address indexed from, address indexed to, uint256 value);
    event Approval(address indexed owner, address indexed spender, uint256 value);
    event MiningReward(address indexed user, bytes32 indexed reportHash, uint256 amount, uint256 score);
    event RewardPoolFunded(address indexed from, uint256 amount);
    event RewardPoolBurned(address indexed from, uint256 amount);

    /**
     * @param _reportSigner     Oráculo que firma los vales.
     * @param _initialSupply    Suministro inicial (va al fondo de recompensas).
     * @param _halvingInterval  Segundos entre halvings (365 días = 31_536_000).
     * @param _rewardFactor     Wei de TKC por punto de score (1e15 = 0,001 TKC).
     * @param _treasury         Destino de la cuota de mantenimiento.
     * @param _maintenanceBps   Cuota de mantenimiento en puntos básicos (0–2000).
     * @param _maxRewardPerClaim Tope de pago por cobro, en wei de TKC.
     * @param _claimCooldown    Segundos de espera entre cobros de una wallet.
     */
    constructor(
        address _reportSigner,
        uint256 _initialSupply,
        uint256 _halvingInterval,
        uint256 _rewardFactor,
        address _treasury,
        uint16 _maintenanceBps,
        uint256 _maxRewardPerClaim,
        uint256 _claimCooldown
    ) {
        require(_reportSigner != address(0), "signer cero");
        require(_initialSupply > 0 && _initialSupply <= MAX_SUPPLY, "suministro fuera de rango");
        require(_rewardFactor > 0, "factor cero");
        require(_maintenanceBps <= 2000, "cuota fuera de rango");
        require(_maintenanceBps == 0 || _treasury != address(0), "tesoreria cero");
        require(_maxRewardPerClaim > 0, "tope por cobro cero");

        reportSigner = _reportSigner;
        halvingInterval = _halvingInterval == 0 ? 365 days : _halvingInterval;
        rewardFactor = _rewardFactor;
        deployedAt = block.timestamp;
        maintenanceBps = _maintenanceBps;
        treasury = _treasury;
        maxRewardPerClaim = _maxRewardPerClaim;
        claimCooldown = _claimCooldown;

        // Todo el suministro nace en el fondo de recompensas, y el saldo del
        // contrato lo refleja: si no, `totalSupply` no cuadraría con la suma de
        // `balanceOf` y el token mentiría a exploradores y carteras.
        rewardPool = _initialSupply;
        totalSupply = _initialSupply;
        balanceOf[address(this)] = _initialSupply;
        emit RewardPoolFunded(address(this), _initialSupply);
        emit Transfer(address(0), address(this), _initialSupply);
    }

    // --- ERC-20 ---

    function transfer(address to, uint256 value) external returns (bool) {
        _transfer(msg.sender, to, value);
        return true;
    }

    function approve(address spender, uint256 value) external returns (bool) {
        allowance[msg.sender][spender] = value;
        emit Approval(msg.sender, spender, value);
        return true;
    }

    function transferFrom(address from, address to, uint256 value) external returns (bool) {
        uint256 allowed = allowance[from][msg.sender];
        require(allowed >= value, "allowance insuficiente");
        if (allowed != type(uint256).max) {
            allowance[from][msg.sender] = allowed - value;
        }
        _transfer(from, to, value);
        return true;
    }

    function _transfer(address from, address to, uint256 value) internal {
        require(to != address(0), "destino cero");
        uint256 fromBalance = balanceOf[from];
        require(fromBalance >= value, "saldo insuficiente");
        unchecked {
            balanceOf[from] = fromBalance - value;
        }
        balanceOf[to] += value;
        emit Transfer(from, to, value);
    }

    // --- Quema (deflacionaria) ---

    /// Quema `value` TKC del propio saldo de quien llama.
    function burn(uint256 value) external {
        uint256 fromBalance = balanceOf[msg.sender];
        require(fromBalance >= value, "saldo insuficiente");
        unchecked {
            balanceOf[msg.sender] = fromBalance - value;
        }
        totalSupply -= value;
        emit Transfer(msg.sender, address(0), value);
        emit RewardPoolBurned(msg.sender, value);
    }

    /// Quema `value` TKC del fondo de recompensas. Solo el oráculo, que es quien
    /// administra el fondo: sirve para retirar de circulación lo que no se vaya
    /// a repartir y hacer la oferta neta más escasa.
    function burnFromPool(uint256 value) external {
        require(msg.sender == reportSigner, "solo oraculo");
        require(rewardPool >= value, "fondo insuficiente");
        unchecked {
            rewardPool -= value;
            balanceOf[address(this)] -= value;
        }
        totalSupply -= value;
        emit RewardPoolBurned(address(this), value);
        emit Transfer(address(this), address(0), value);
    }

    // --- Minado ---

    /// Score de un informe: suma ponderada de las unidades, en "puntos".
    /// 1 punto paga `rewardFactor` wei de TKC (con 1e15, 0,001 TKC).
    function scoreOf(
        uint256 relayUnits,
        uint256 storeUnits,
        uint256 uptimeUnits,
        uint256 callUnits,
        uint256 reputationUnits
    ) public pure returns (uint256) {
        return
            relayUnits * W_RELAY +
            storeUnits * W_STORE +
            uptimeUnits * W_UPTIME +
            callUnits * W_CALL +
            reputationUnits * W_REPUTATION;
    }

    /// Cuánto paga ahora mismo un informe, con halving aplicado. Público para
    /// que la UI (y los tests) puedan comparar con lo que calculó el backend.
    function rewardFor(
        uint256 relayUnits,
        uint256 storeUnits,
        uint256 uptimeUnits,
        uint256 callUnits,
        uint256 reputationUnits
    ) public view returns (uint256) {
        return _reward(scoreOf(relayUnits, storeUnits, uptimeUnits, callUnits, reputationUnits));
    }

    /// Aplica el halving a un score ya calculado. Con divisor 0 (pasados ~64
    /// halvings) el pago es 0, no un revert por división por cero.
    function _reward(uint256 score) internal view returns (uint256) {
        uint256 divisor = _rewardDivisor();
        if (divisor == 0) return 0;
        return (score * rewardFactor) / divisor;
    }

    function _rewardDivisor() internal view returns (uint256) {
        uint256 halvings = (block.timestamp - deployedAt) / halvingInterval;
        // A partir de 64 halvings el pago ya sería 0; se corta para no desbordar
        // al calcular 2 ** halvings.
        if (halvings >= 64) return 0;
        return 2 ** halvings;
    }

    /**
     * Cobra la recompensa de minado de un informe firmado por el oráculo.
     *
     * El digest se reconstruye aquí con los datos REALES de esta cadena y este
     * contrato (`block.chainid` y `address(this)`), no con lo que mande el
     * cliente: un vale firmado para otra red o para otro contrato no cuela.
     */
    function claimMiningReward(
        bytes32 reportHash,
        uint256 relayUnits,
        uint256 storeUnits,
        uint256 uptimeUnits,
        uint256 callUnits,
        uint256 reputationUnits,
        uint256 deadline,
        bytes calldata signature
    ) external {
        require(block.timestamp <= deadline, "vale caducado");
        require(!usedReport[reportHash], "informe ya cobrado");
        require(
            block.timestamp >= lastClaimAt[msg.sender] + claimCooldown,
            "espera entre cobros"
        );

        bytes32 digest = keccak256(
            abi.encode(
                block.chainid,
                address(this),
                msg.sender,
                reportHash,
                relayUnits,
                storeUnits,
                uptimeUnits,
                callUnits,
                reputationUnits,
                deadline
            )
        );

        require(_recover(digest, signature) == reportSigner, "firma invalida");

        uint256 score = scoreOf(relayUnits, storeUnits, uptimeUnits, callUnits, reputationUnits);
        uint256 reward = _reward(score);
        require(reward > 0, "recompensa cero");
        require(reward <= maxRewardPerClaim, "supera el tope por cobro");
        require(rewardPool >= reward, "fondo agotado");

        // La cuota de mantenimiento sale del mismo importe y se paga en el acto:
        // no se acumula ni se puede tocar después. Es pública (`maintenanceBps`)
        // para que la app la enseñe antes de firmar.
        uint256 fee = (reward * maintenanceBps) / 10_000;
        uint256 payout = reward - fee;

        usedReport[reportHash] = true;
        lastClaimAt[msg.sender] = block.timestamp;
        unchecked {
            rewardPool -= reward;
            balanceOf[address(this)] -= reward;
        }

        if (fee > 0) {
            balanceOf[treasury] += fee;
            emit Transfer(address(this), treasury, fee);
        }
        balanceOf[msg.sender] += payout;

        emit Transfer(address(this), msg.sender, payout);
        emit MiningReward(msg.sender, reportHash, payout, score);
    }

    /// Prefijo estándar EIP-191 ("\x19Ethereum Signed Message:\n32") sobre el
    /// digest, que es lo que firma ethers del lado del backend.
    function _recover(bytes32 digest, bytes calldata signature) internal pure returns (address) {
        require(signature.length == 65, "firma mal formada");
        bytes32 r;
        bytes32 s;
        uint8 v;
        assembly {
            r := calldataload(signature.offset)
            s := calldataload(add(signature.offset, 32))
            v := byte(0, calldataload(add(signature.offset, 64)))
        }
        // La mitad del orden de secp256k1. Sin este tope, cada firma tiene una
        // segunda versión válida (s' = n - s) y el mismo vale podría presentarse
        // con dos firmas distintas.
        require(
            uint256(s) <= 0x7FFFFFFFFFFFFFFFFFFFFFFFFFFFFFFF5D576E7357A4501DDFE92F46681B20A0,
            "firma maleable"
        );
        require(v == 27 || v == 28, "v invalida");
        return ecrecover(keccak256(abi.encodePacked("\x19Ethereum Signed Message:\n32", digest)), v, r, s);
    }
}
