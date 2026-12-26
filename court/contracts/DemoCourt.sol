// SPDX-License-Identifier: MIT
pragma solidity 0.8.30;

import {IArbitratorV2, IArbitrableV2, IEvidenceModule} from "./HushpassBond.sol";

/// @notice LOCAL TEST DOUBLE ONLY. No jury selection, voting or appeals.
/// The judge on stage chooses a hypothetical ruling to exercise the real settlement contract.
contract DemoCourt is IArbitratorV2, IEvidenceModule {
    address private immutable judge = msg.sender;
    uint256 private next = 0;
    mapping(uint256 => IArbitrableV2) private targets;

    event DisputeCreation(uint256 indexed _disputeID, address indexed _arbitrable);
    event Evidence(uint256 indexed _externalDisputeID, address indexed _party, string _evidence);
    event DisputeTemplate(uint256 indexed _templateId, string indexed _templateTag,
        string _templateData, string _templateDataMappings);

    function arbitrationCost(bytes calldata) public pure override returns (uint256) {
        return 0.001 ether;
    }

    function createDispute(uint256 choices, bytes calldata data) external payable override returns (uint256 id) {
        require(choices == 2 && msg.value == arbitrationCost(data));
        id = next++;
        targets[id] = IArbitrableV2(msg.sender);
        emit DisputeCreation(id, msg.sender);
    }

    function submitEvidence(uint256 group, string calldata entry) external override {
        emit Evidence(group, msg.sender, entry);
    }

    function setDisputeTemplate(string calldata tag, string calldata data, string calldata mappings)
        external returns (uint256)
    {
        require(msg.sender == judge);
        emit DisputeTemplate(1, tag, data, mappings);
        return 1;
    }

    function decide(uint256 disputeId, uint256 ruling) external {
        require(msg.sender == judge, "Local judge only");
        targets[disputeId].rule(disputeId, ruling);
    }
}
