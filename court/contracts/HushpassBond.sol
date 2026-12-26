// SPDX-License-Identifier: MIT
pragma solidity 0.8.30;

import {Strings} from "@openzeppelin/contracts/utils/Strings.sol";
import {Bytes} from "@openzeppelin/contracts/utils/Bytes.sol";

// Native-ETH subset of Kleros V2. Signatures match kleros-v2/contracts/src/arbitration/interfaces.
interface IArbitratorV2 {
    function arbitrationCost(bytes calldata extraData) external view returns (uint256);
    function createDispute(uint256 choices, bytes calldata extraData) external payable returns (uint256);
}

interface IArbitrableV2 {
    event DisputeRequest(IArbitratorV2 indexed _arbitrator, uint256 indexed _arbitratorDisputeID,
        uint256 _externalDisputeID, uint256 _templateId, string _templateUri);
    event Ruling(IArbitratorV2 indexed _arbitrator, uint256 indexed _disputeID, uint256 _ruling);
    function rule(uint256 disputeId, uint256 ruling) external;
}

interface IEvidenceModule {
    function submitEvidence(uint256 group, string calldata evidence) external;
}

/// @notice One performance bond per voucher. Acceptance of an eligibility receipt
/// is the agent's job. Kleros decides only whether the voucher fulfilled the promise.
contract HushpassBond is IArbitrableV2 {
    enum State { Missing, Posted, Submitted, Disputed, Settled }

    struct Bond {
        address agent;
        address user;
        State state;
        uint64 deadline;
        uint256 amount;
        bytes32 policyHash;
        bytes32 reportHash;
        bytes32 receipt;
        bytes32 evidenceHash;
        uint256 disputeId;
        uint256 fee;
        uint256 ruling;
        uint256 agentCredit;
        uint256 userCredit;
    }

    IArbitratorV2 public immutable arbitrator;
    IEvidenceModule public immutable evidence;
    uint256 public immutable templateId;
    bytes public extraData;
    uint256 private count;
    mapping(uint256 => Bond) private bonds;
    mapping(uint256 => uint256) public bondOfDispute;

    event Posted(uint256 indexed id, address indexed agent, address indexed user, bytes32 policyHash, uint256 amount);
    event Submitted(uint256 indexed id, bytes32 reportHash, bytes32 receipt);
    event Settled(uint256 indexed id, uint256 toAgent, uint256 toUser);
    event Withdrawn(uint256 indexed id, address indexed recipient, uint256 amount);

    constructor(IArbitratorV2 core, IEvidenceModule module, uint256 template, uint96 courtId) {
        require(address(core).code.length > 0 && address(module).code.length > 0 && courtId > 0);
        arbitrator = core;
        evidence = module;
        templateId = template;
        extraData = abi.encode(uint256(courtId), uint256(3), uint256(1)); // three jurors, Classic kit
    }

    function read(uint256 id) external view returns (Bond memory) {
        require(bonds[id].state != State.Missing, "Unknown bond");
        return bonds[id];
    }

    function arbitrationCost() public view returns (uint256) {
        return arbitrator.arbitrationCost(extraData);
    }

    function post(address user, bytes32 policyHash) external payable returns (uint256 id) {
        require(user != address(0) && user != msg.sender && msg.value > 0 && policyHash != 0, "Invalid bond");
        id = ++count; // 0 is reserved as the sentinel in bondOfDispute
        Bond storage b = bonds[id];
        b.agent = msg.sender;
        b.user = user;
        b.state = State.Posted;
        b.deadline = uint64(block.timestamp + 1 days);
        b.amount = msg.value;
        b.policyHash = policyHash;
        emit Posted(id, msg.sender, user, policyHash, b.amount);
    }

    function submit(uint256 id, bytes32 reportHash, bytes32 receipt) external {
        Bond storage b = bonds[id];
        require(msg.sender == b.agent && b.state == State.Posted, "Agent only, before delivery");
        require(block.timestamp < b.deadline && reportHash != 0, "Invalid delivery");
        b.state = State.Submitted;
        b.deadline = uint64(block.timestamp + 1 days);
        b.reportHash = reportHash;
        b.receipt = receipt;
        emit Submitted(id, reportHash, receipt);
    }

    function accept(uint256 id) external {
        Bond storage b = bonds[id];
        require(msg.sender == b.user && b.state == State.Submitted, "User only, after delivery");
        _settle(id, b, 0);
    }

    // Before delivery the reservation expires. After delivery the review period expires.
    // A dispute stops both paths. There is no operator override.
    function reclaim(uint256 id) external {
        Bond storage b = bonds[id];
        require(b.state == State.Posted || b.state == State.Submitted, "Cannot reclaim");
        require(block.timestamp >= b.deadline, "Window open");
        _settle(id, b, 0);
    }

    // A unique external evidence group, distinct from Kleros Core's dispute number.
    function group(uint256 id) public view returns (uint256) {
        return uint256(keccak256(abi.encode(block.chainid, address(this), id)));
    }

    function challenge(uint256 id, bytes32 digest, string calldata policy, string calldata report) external payable {
        Bond storage b = bonds[id];
        require(msg.sender == b.user && b.state == State.Submitted, "User only, after delivery");
        require(block.timestamp < b.deadline && digest != 0, "Invalid challenge");
        require(msg.value == arbitrationCost(), "Wrong arbitration fee");

        string memory entry;
        // A receipted Hushpass delivery must include both committed texts.
        // The digest-only path is available solely for unreceipted reservations.
        if (b.receipt != 0 || bytes(policy).length != 0 || bytes(report).length != 0) {
            require(bytes(policy).length > 0 && bytes(report).length > 0, "Missing terms");
            require(sha256(bytes(policy)) == b.policyHash && sha256(bytes(report)) == b.reportHash, "Terms changed");
            // Match JSON.stringify({policy,report,receipt}) for UTF-8 text and lowercase hex.
            string memory receipt = Strings.toHexString(uint256(b.receipt), 32);
            receipt = string(Bytes.slice(bytes(receipt), 2));
            string memory terms = string.concat('{"policy":"', Strings.escapeJSON(policy),
                '","report":"', Strings.escapeJSON(report), '","receipt":"', receipt, '"}');
            require(sha256(bytes(terms)) == digest, "Evidence changed");
            entry = string.concat('{"name":"Committed voucher terms","description":"', Strings.escapeJSON(terms), '"}');
        }

        b.state = State.Disputed;
        b.evidenceHash = digest;
        b.fee = msg.value;
        uint256 disputeId = arbitrator.createDispute{value: msg.value}(2, extraData);
        require(bondOfDispute[disputeId] == 0, "Repeated dispute");
        b.disputeId = disputeId;
        bondOfDispute[disputeId] = id;
        uint256 externalId = group(id);
        emit DisputeRequest(arbitrator, disputeId, externalId, templateId, "");
        if (bytes(entry).length > 0) evidence.submitEvidence(externalId, entry);
    }

    function rule(uint256 disputeId, uint256 ruling) external override {
        require(msg.sender == address(arbitrator), "Arbitrator only");
        uint256 id = bondOfDispute[disputeId];
        Bond storage b = bonds[id];
        require(b.state == State.Disputed && ruling <= 2, "Invalid ruling");
        b.ruling = ruling;
        // Refusal splits the bond, odd wei to the agent. No external calls during the callback.
        uint256 compensation = ruling == 2 ? b.amount : ruling == 0 ? b.amount / 2 : 0;
        _settle(id, b, compensation);
        emit Ruling(arbitrator, disputeId, ruling);
    }

    function _settle(uint256 id, Bond storage b, uint256 compensation) private {
        b.state = State.Settled;
        b.userCredit = compensation;
        b.agentCredit = b.amount - compensation;
        emit Settled(id, b.agentCredit, b.userCredit);
    }

    // Anyone may cover gas. Payouts can only go to the named beneficiary.
    function withdraw(uint256 id, address payable recipient) external {
        Bond storage b = bonds[id];
        require(b.state == State.Settled && (recipient == b.agent || recipient == b.user), "Not payable");
        bool toAgent = recipient == b.agent;
        uint256 amount = toAgent ? b.agentCredit : b.userCredit;
        require(amount != 0, "Nothing to withdraw");
        if (toAgent) b.agentCredit = 0;
        else b.userCredit = 0;
        (bool ok, ) = recipient.call{value: amount}("");
        require(ok, "Transfer failed");
        emit Withdrawn(id, recipient, amount);
    }
}
