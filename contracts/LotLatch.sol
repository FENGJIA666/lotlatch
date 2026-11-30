// SPDX-License-Identifier: MIT
pragma solidity 0.8.30;

interface ISettlementToken {
    function transfer(address recipient, uint256 amount) external returns (bool);
    function transferFrom(address sender, address recipient, uint256 amount) external returns (bool);
}

/// @notice A buyer reserves units at a fixed price. A full lot pays its supplier
///         in the final buyer's transaction. After expiry, each buyer can reclaim
///         the full value of an unfilled order independently.
contract LotLatch {
    struct Lot {
        address organizer;
        address supplier;
        string label;
        uint256 unitPrice;
        uint32 targetUnits;
        uint32 pledgedUnits;
        uint64 deadline;
        bool settled;
    }

    error InvalidTerms();
    error UnknownLot();
    error LotClosed();
    error InvalidQuantity();
    error RefundUnavailable();
    error TokenTransferFailed();

    event LotCreated(uint256 indexed lotId, address indexed organizer, address indexed supplier);
    event UnitsPledged(uint256 indexed lotId, address indexed buyer, uint32 units, uint256 amount);
    event LotSettled(uint256 indexed lotId, address indexed supplier, uint256 amount);
    event BuyerRefunded(uint256 indexed lotId, address indexed buyer, uint32 units, uint256 amount);

    ISettlementToken public immutable token;
    uint256 public lotCount;
    mapping(uint256 => Lot) private lots;
    mapping(uint256 => mapping(address => uint32)) public unitsOf;

    constructor(address settlementToken) {
        if (settlementToken.code.length == 0) revert InvalidTerms();
        token = ISettlementToken(settlementToken);
    }

    function createLot(address supplier, string calldata label, uint256 unitPrice, uint32 targetUnits, uint64 deadline)
        external returns (uint256 lotId)
    {
        if (supplier == address(0) || supplier == address(this) || supplier == address(token)
            || bytes(label).length == 0 || bytes(label).length > 120
            || unitPrice == 0 || targetUnits == 0 || unitPrice > type(uint256).max / targetUnits
            || deadline <= block.timestamp) revert InvalidTerms();

        lotId = ++lotCount;
        lots[lotId] = Lot(msg.sender, supplier, label, unitPrice, targetUnits, 0, deadline, false);
        emit LotCreated(lotId, msg.sender, supplier);
    }

    function getLot(uint256 lotId) external view returns (Lot memory) {
        return existingLot(lotId);
    }

    function pledge(uint256 lotId, uint32 units) external {
        Lot storage lot = existingLot(lotId);
        if (lot.settled || block.timestamp >= lot.deadline) revert LotClosed();
        if (units == 0 || units > lot.targetUnits - lot.pledgedUnits) revert InvalidQuantity();

        uint256 amount = lot.unitPrice * units;
        lot.pledgedUnits += units;
        unitsOf[lotId][msg.sender] += units;
        bool completed = lot.pledgedUnits == lot.targetUnits;
        if (completed) lot.settled = true;
        if (!token.transferFrom(msg.sender, address(this), amount)) revert TokenTransferFailed();
        emit UnitsPledged(lotId, msg.sender, units, amount);

        if (completed) {
            uint256 settlement = lot.unitPrice * lot.targetUnits;
            if (!token.transfer(lot.supplier, settlement)) revert TokenTransferFailed();
            emit LotSettled(lotId, lot.supplier, settlement);
        }
    }

    function refund(uint256 lotId) external {
        Lot storage lot = existingLot(lotId);
        uint32 units = unitsOf[lotId][msg.sender];
        if (lot.settled || block.timestamp < lot.deadline || units == 0) revert RefundUnavailable();

        delete unitsOf[lotId][msg.sender];
        uint256 amount = units * lot.unitPrice;
        if (!token.transfer(msg.sender, amount)) revert TokenTransferFailed();
        emit BuyerRefunded(lotId, msg.sender, units, amount);
    }

    function existingLot(uint256 lotId) private view returns (Lot storage lot) {
        lot = lots[lotId];
        if (lot.organizer == address(0)) revert UnknownLot();
    }
}
