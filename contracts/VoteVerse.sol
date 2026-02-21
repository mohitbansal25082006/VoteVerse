// SPDX-License-Identifier: MIT
pragma solidity ^0.8.28;

// ================================================================
// VoteVerse.sol
// ================================================================
//
// WHAT IS IN THIS FILE:
//
//   Part 1 features (voting system):
//     - Multi-election support with time-based windows
//     - Candidate management (add, list, retrieve)
//     - Double-vote prevention per election per wallet
//     - Optional voter whitelist / registration
//     - Batch voter registration (up to 500 addresses)
//     - Election finalization and winner declaration
//     - All view functions (free to call, no gas)
//
//   Part 3 NEW features (NFT Voter Badge):
//     - ERC-721 NFT standard, built from scratch (no OpenZeppelin)
//     - Every castVote() automatically mints a badge NFT to the voter
//     - On-chain SVG image generated entirely in Solidity
//     - Base64-encoded JSON metadata returned from tokenURI()
//     - Fully decentralized: no IPFS, no server required
//     - Compatible with MetaMask, OpenSea, and Etherscan
//
// HOW TO USE:
//   npx hardhat compile
//   npx hardhat test
//   npx hardhat ignition deploy ignition/modules/VoteVerseModule.ts --network sepolia --verify
//
// ================================================================


// ================================================================
// SECTION 1: INTERFACES
// ================================================================
//
// An interface defines WHAT functions must exist without saying
// HOW they work. IERC721 is the standard that every NFT contract
// must implement. Any wallet or marketplace (MetaMask, OpenSea)
// knows how to read this standard.
//

interface IERC721 {
    event Transfer(address indexed from, address indexed to, uint256 indexed tokenId);
    event Approval(address indexed owner, address indexed approved, uint256 indexed tokenId);
    event ApprovalForAll(address indexed owner, address indexed operator, bool approved);

    function balanceOf(address owner) external view returns (uint256);
    function ownerOf(uint256 tokenId) external view returns (address);
    function safeTransferFrom(address from, address to, uint256 tokenId, bytes calldata data) external;
    function safeTransferFrom(address from, address to, uint256 tokenId) external;
    function transferFrom(address from, address to, uint256 tokenId) external;
    function approve(address to, uint256 tokenId) external;
    function setApprovalForAll(address operator, bool approved) external;
    function getApproved(uint256 tokenId) external view returns (address);
    function isApprovedForAll(address owner, address operator) external view returns (bool);
}

interface IERC721Metadata is IERC721 {
    function name()   external view returns (string memory);
    function symbol() external view returns (string memory);
    function tokenURI(uint256 tokenId) external view returns (string memory);
}

interface IERC721Receiver {
    function onERC721Received(
        address operator,
        address from,
        uint256 tokenId,
        bytes calldata data
    ) external returns (bytes4);
}


// ================================================================
// SECTION 2: ERC721Base (abstract base contract)
// ================================================================
//
// We put all ERC-721 boilerplate here so VoteVerse stays clean.
// VoteVerse inherits ERC721Base and only adds voting logic on top.
//
// Abstract = cannot be deployed on its own. Must be inherited.
//

abstract contract ERC721Base is IERC721Metadata {

    string private _name;
    string private _symbol;

    // tokenId -> owner
    mapping(uint256 => address) private _owners;

    // owner -> token count
    mapping(address => uint256) private _balances;

    // tokenId -> approved spender
    mapping(uint256 => address) private _tokenApprovals;

    // owner -> operator -> can spend all
    mapping(address => mapping(address => bool)) private _operatorApprovals;

    // ----------------------------------------------------------------
    // Constructor
    // ----------------------------------------------------------------

    constructor(string memory name_, string memory symbol_) {
        _name   = name_;
        _symbol = symbol_;
    }

    // ----------------------------------------------------------------
    // ERC-721 Standard Functions
    // ----------------------------------------------------------------

    function name() public view virtual override returns (string memory) {
        return _name;
    }

    function symbol() public view virtual override returns (string memory) {
        return _symbol;
    }

    function balanceOf(address owner) public view virtual override returns (uint256) {
        require(owner != address(0), "ERC721: address zero is not a valid owner");
        return _balances[owner];
    }

    function ownerOf(uint256 tokenId) public view virtual override returns (address) {
        address owner = _owners[tokenId];
        require(owner != address(0), "ERC721: invalid token ID");
        return owner;
    }

    function approve(address to, uint256 tokenId) public virtual override {
        address owner = ownerOf(tokenId);
        require(to != owner, "ERC721: approval to current owner");
        require(
            msg.sender == owner || isApprovedForAll(owner, msg.sender),
            "ERC721: approve caller is not token owner or approved for all"
        );
        _tokenApprovals[tokenId] = to;
        emit Approval(owner, to, tokenId);
    }

    function getApproved(uint256 tokenId) public view virtual override returns (address) {
        require(_owners[tokenId] != address(0), "ERC721: invalid token ID");
        return _tokenApprovals[tokenId];
    }

    function setApprovalForAll(address operator, bool approved) public virtual override {
        require(msg.sender != operator, "ERC721: approve to caller");
        _operatorApprovals[msg.sender][operator] = approved;
        emit ApprovalForAll(msg.sender, operator, approved);
    }

    function isApprovedForAll(address owner, address operator)
        public view virtual override returns (bool)
    {
        return _operatorApprovals[owner][operator];
    }

    function transferFrom(address from, address to, uint256 tokenId)
        public virtual override
    {
        require(
            _isApprovedOrOwner(msg.sender, tokenId),
            "ERC721: caller is not token owner or approved"
        );
        _transfer(from, to, tokenId);
    }

    function safeTransferFrom(address from, address to, uint256 tokenId)
        public virtual override
    {
        safeTransferFrom(from, to, tokenId, "");
    }

    function safeTransferFrom(address from, address to, uint256 tokenId, bytes memory data)
        public virtual override
    {
        require(
            _isApprovedOrOwner(msg.sender, tokenId),
            "ERC721: caller is not token owner or approved"
        );
        _safeTransfer(from, to, tokenId, data);
    }

    // ----------------------------------------------------------------
    // Internal helpers
    // ----------------------------------------------------------------

    function _safeTransfer(
        address from,
        address to,
        uint256 tokenId,
        bytes memory data
    ) internal virtual {
        _transfer(from, to, tokenId);
        require(
            _checkOnERC721Received(from, to, tokenId, data),
            "ERC721: transfer to non ERC721Receiver implementer"
        );
    }

    function _isApprovedOrOwner(address spender, uint256 tokenId)
        internal view virtual returns (bool)
    {
        address owner = ownerOf(tokenId);
        return (
            spender == owner ||
            isApprovedForAll(owner, spender) ||
            getApproved(tokenId) == spender
        );
    }

    function _mint(address to, uint256 tokenId) internal virtual {
        require(to != address(0),               "ERC721: mint to the zero address");
        require(_owners[tokenId] == address(0), "ERC721: token already minted");
        _balances[to]    += 1;
        _owners[tokenId]  = to;
        emit Transfer(address(0), to, tokenId);
    }

    function _transfer(address from, address to, uint256 tokenId) internal virtual {
        require(ownerOf(tokenId) == from, "ERC721: transfer from incorrect owner");
        require(to != address(0),         "ERC721: transfer to the zero address");
        delete _tokenApprovals[tokenId];
        _balances[from] -= 1;
        _balances[to]   += 1;
        _owners[tokenId] = to;
        emit Transfer(from, to, tokenId);
    }

    function _checkOnERC721Received(
        address from,
        address to,
        uint256 tokenId,
        bytes memory data
    ) private returns (bool) {
        if (to.code.length > 0) {
            try IERC721Receiver(to).onERC721Received(msg.sender, from, tokenId, data)
                returns (bytes4 retval)
            {
                return retval == IERC721Receiver.onERC721Received.selector;
            } catch {
                return false;
            }
        }
        return true;
    }

    // ----------------------------------------------------------------
    // Utility: uint256 -> decimal string
    // Needed for building on-chain SVG and JSON metadata.
    // ----------------------------------------------------------------

    function _toString(uint256 value) internal pure returns (string memory) {
        if (value == 0) return "0";
        uint256 temp   = value;
        uint256 digits = 0;
        while (temp != 0) { digits++; temp /= 10; }
        bytes memory buffer = new bytes(digits);
        while (value != 0) {
            digits   -= 1;
            buffer[digits] = bytes1(uint8(48 + uint256(value % 10)));
            value    /= 10;
        }
        return string(buffer);
    }

    // ----------------------------------------------------------------
    // Utility: bytes -> base64 string
    //
    // NFT metadata is stored as:
    //   data:application/json;base64,<base64(json)>
    //
    // The JSON has:
    //   "image": "data:image/svg+xml;base64,<base64(svg)>"
    //
    // This means the entire NFT lives on-chain. No IPFS, no server.
    // ----------------------------------------------------------------

    function _toBase64(bytes memory data) internal pure returns (string memory) {
        bytes memory TABLE =
            "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/";

        uint256 encodedLen = 4 * ((data.length + 2) / 3);
        bytes memory result = new bytes(encodedLen + 32);
        bytes memory table  = TABLE;

        assembly {
            let tablePtr  := add(table, 1)
            let resultPtr := add(result, 32)

            for { let i := 0 } lt(i, mload(data)) { } {
                i := add(i, 3)
                let input := and(mload(add(data, i)), 0xffffff)

                let out := mload(add(tablePtr, and(shr(18, input), 0x3F)))
                out := shl(8, out)
                out := add(out, and(mload(add(tablePtr, and(shr(12, input), 0x3F))), 0xFF))
                out := shl(8, out)
                out := add(out, and(mload(add(tablePtr, and(shr(6, input), 0x3F))), 0xFF))
                out := shl(8, out)
                out := add(out, and(mload(add(tablePtr, and(input, 0x3F))), 0xFF))
                out := shl(224, out)
                mstore(resultPtr, out)
                resultPtr := add(resultPtr, 4)
            }

            switch mod(mload(data), 3)
            case 1 { mstore(sub(resultPtr, 2), shl(240, 0x3d3d)) }
            case 2 { mstore(sub(resultPtr, 1), shl(248, 0x3d))   }
            mstore(result, encodedLen)
        }

        return string(result);
    }
}


// ================================================================
// SECTION 3: VoteVerse (main contract)
// ================================================================

contract VoteVerse is ERC721Base {

    // ============================================================
    // Data Structures
    // ============================================================

    struct Candidate {
        uint256 id;
        string  name;
        string  description;
        string  imageUrl;
        uint256 voteCount;
    }

    struct Election {
        uint256 id;
        string  title;
        string  description;
        uint256 startTime;
        uint256 endTime;
        bool    isActive;
        bool    resultsFinalized;
        uint256 totalVotes;
        uint256 candidateCount;
    }

    // VoterBadge stores metadata for each minted NFT.
    // Stored on-chain so tokenURI() can generate the image anytime.
    struct VoterBadge {
        uint256 electionId;
        uint256 candidateId;
        string  electionTitle;   // snapshot at mint time
        string  candidateName;   // snapshot at mint time
        uint256 mintedAt;        // block.timestamp when minted
    }

    // ============================================================
    // State Variables
    // ============================================================

    address public admin;
    uint256 public electionCount;
    uint256 public totalTokensMinted;

    // Election storage
    mapping(uint256 => Election)                              public elections;
    mapping(uint256 => mapping(uint256 => Candidate))         public candidates;

    // Voting records
    mapping(uint256 => mapping(address => bool))              public hasVoted;
    mapping(uint256 => mapping(address => uint256))           public voterChoice;

    // Whitelist
    mapping(uint256 => mapping(address => bool))              public registeredVoters;
    mapping(uint256 => bool)                                  public requiresRegistration;

    // NFT badge records
    mapping(uint256 => VoterBadge)                            public voterBadges;
    mapping(uint256 => mapping(address => uint256))           public voterBadgeToken;

    // ============================================================
    // Events
    // ============================================================

    event ElectionCreated(
        uint256 indexed electionId,
        string  title,
        uint256 startTime,
        uint256 endTime
    );

    event CandidateAdded(
        uint256 indexed electionId,
        uint256 indexed candidateId,
        string  name
    );

    event VoteCast(
        uint256 indexed electionId,
        uint256 indexed candidateId,
        address indexed voter
    );

    event ResultsFinalized(
        uint256 indexed electionId,
        uint256 winnerId
    );

    event VoterRegistered(
        uint256 indexed electionId,
        address indexed voter
    );

    event VoterBadgeMinted(
        uint256 indexed tokenId,
        uint256 indexed electionId,
        address indexed voter
    );

    // ============================================================
    // Modifiers
    // ============================================================

    modifier onlyAdmin() {
        require(msg.sender == admin, "VoteVerse: Only admin can perform this action");
        _;
    }

    modifier validElection(uint256 _electionId) {
        require(
            _electionId > 0 && _electionId <= electionCount,
            "VoteVerse: Invalid election ID"
        );
        _;
    }

    modifier electionOpen(uint256 _electionId) {
        Election storage e = elections[_electionId];
        require(e.isActive,                      "VoteVerse: Election is not active");
        require(block.timestamp >= e.startTime,  "VoteVerse: Election has not started yet");
        require(block.timestamp <= e.endTime,    "VoteVerse: Election has ended");
        _;
    }

    // ============================================================
    // Constructor
    // ============================================================

    constructor() ERC721Base("VoteVerse Voter Badge", "VVBADGE") {
        admin             = msg.sender;
        electionCount     = 0;
        totalTokensMinted = 0;
    }

    // ============================================================
    // Admin Functions
    // ============================================================

    function createElection(
        string memory _title,
        string memory _description,
        uint256       _startTime,
        uint256       _endTime,
        bool          _requiresRegistration
    ) external onlyAdmin returns (uint256) {
        require(bytes(_title).length > 0,      "VoteVerse: Title cannot be empty");
        require(_startTime >= block.timestamp, "VoteVerse: Start time must be in the future");
        require(_endTime > _startTime,         "VoteVerse: End time must be after start time");

        electionCount++;
        uint256 id = electionCount;

        elections[id] = Election({
            id:               id,
            title:            _title,
            description:      _description,
            startTime:        _startTime,
            endTime:          _endTime,
            isActive:         true,
            resultsFinalized: false,
            totalVotes:       0,
            candidateCount:   0
        });

        requiresRegistration[id] = _requiresRegistration;

        emit ElectionCreated(id, _title, _startTime, _endTime);
        return id;
    }

    function addCandidate(
        uint256       _electionId,
        string memory _name,
        string memory _description,
        string memory _imageUrl
    ) external onlyAdmin validElection(_electionId) returns (uint256) {
        require(bytes(_name).length > 0, "VoteVerse: Candidate name cannot be empty");

        Election storage e = elections[_electionId];
        require(
            block.timestamp < e.endTime,
            "VoteVerse: Cannot add candidates after election ends"
        );

        e.candidateCount++;
        uint256 candId = e.candidateCount;

        candidates[_electionId][candId] = Candidate({
            id:          candId,
            name:        _name,
            description: _description,
            imageUrl:    _imageUrl,
            voteCount:   0
        });

        emit CandidateAdded(_electionId, candId, _name);
        return candId;
    }

    function registerVoter(uint256 _electionId, address _voter)
        external
        onlyAdmin
        validElection(_electionId)
    {
        require(_voter != address(0),                   "VoteVerse: Invalid voter address");
        require(!registeredVoters[_electionId][_voter], "VoteVerse: Voter already registered");
        registeredVoters[_electionId][_voter] = true;
        emit VoterRegistered(_electionId, _voter);
    }

    function batchRegisterVoters(uint256 _electionId, address[] calldata _voters)
        external
        onlyAdmin
        validElection(_electionId)
    {
        require(_voters.length > 0,    "VoteVerse: Empty voter list");
        require(_voters.length <= 500, "VoteVerse: Too many voters at once (max 500)");

        for (uint256 i = 0; i < _voters.length; i++) {
            address v = _voters[i];
            if (v != address(0) && !registeredVoters[_electionId][v]) {
                registeredVoters[_electionId][v] = true;
                emit VoterRegistered(_electionId, v);
            }
        }
    }

    function finalizeElection(uint256 _electionId)
        external
        onlyAdmin
        validElection(_electionId)
    {
        Election storage e = elections[_electionId];
        require(!e.resultsFinalized, "VoteVerse: Results already finalized");
        e.isActive         = false;
        e.resultsFinalized = true;
        uint256 winnerId   = getWinner(_electionId);
        emit ResultsFinalized(_electionId, winnerId);
    }

    // ============================================================
    // Voter Functions
    // ============================================================

    function castVote(uint256 _electionId, uint256 _candidateId)
        external
        validElection(_electionId)
        electionOpen(_electionId)
    {
        require(
            !hasVoted[_electionId][msg.sender],
            "VoteVerse: You have already voted in this election"
        );

        Election storage e = elections[_electionId];
        require(
            _candidateId > 0 && _candidateId <= e.candidateCount,
            "VoteVerse: Invalid candidate ID"
        );

        if (requiresRegistration[_electionId]) {
            require(
                registeredVoters[_electionId][msg.sender],
                "VoteVerse: You are not registered to vote in this election"
            );
        }

        // Record vote on-chain
        hasVoted[_electionId][msg.sender]    = true;
        voterChoice[_electionId][msg.sender] = _candidateId;
        candidates[_electionId][_candidateId].voteCount++;
        e.totalVotes++;

        emit VoteCast(_electionId, _candidateId, msg.sender);

        // Mint NFT badge automatically
        _mintVoterBadge(_electionId, _candidateId, msg.sender);
    }

    // ============================================================
    // Internal: NFT Minting
    // ============================================================

    function _mintVoterBadge(
        uint256 _electionId,
        uint256 _candidateId,
        address _voter
    ) internal {
        totalTokensMinted++;
        uint256 newTokenId = totalTokensMinted;

        // Store badge metadata permanently on-chain
        voterBadges[newTokenId] = VoterBadge({
            electionId:    _electionId,
            candidateId:   _candidateId,
            electionTitle: elections[_electionId].title,
            candidateName: candidates[_electionId][_candidateId].name,
            mintedAt:      block.timestamp
        });

        // Track which token a voter holds for a given election
        voterBadgeToken[_electionId][_voter] = newTokenId;

        // ERC-721 mint: records ownership and emits Transfer event
        _mint(_voter, newTokenId);

        emit VoterBadgeMinted(newTokenId, _electionId, _voter);
    }

    // ============================================================
    // ERC-721: tokenURI (On-Chain SVG Metadata)
    // ============================================================

    function tokenURI(uint256 tokenId)
        public view virtual override returns (string memory)
    {
        require(
            ownerOf(tokenId) != address(0),
            "ERC721Metadata: URI query for nonexistent token"
        );

        VoterBadge memory badge = voterBadges[tokenId];

        string memory svg       = _buildSVG(badge, tokenId);
        string memory svgBase64 = _toBase64(bytes(svg));

        string memory json = string(abi.encodePacked(
            '{"name":"VoteVerse Voter Badge #',
            _toString(tokenId),
            '","description":"Official proof-of-vote NFT for \\"',
            badge.electionTitle,
            '\\".",',
            '"attributes":[',
                '{"trait_type":"Election","value":"',    badge.electionTitle,           '"},',
                '{"trait_type":"Voted For","value":"',   badge.candidateName,           '"},',
                '{"trait_type":"Election ID","value":"', _toString(badge.electionId),   '"},',
                '{"trait_type":"Token ID","value":"',    _toString(tokenId),            '"}',
            '],',
            '"image":"data:image/svg+xml;base64,', svgBase64, '"}'
        ));

        return string(abi.encodePacked(
            "data:application/json;base64,",
            _toBase64(bytes(json))
        ));
    }

    function _buildSVG(VoterBadge memory badge, uint256 tokenId)
        internal pure returns (string memory)
    {
        return string(abi.encodePacked(
            '<svg xmlns="http://www.w3.org/2000/svg"',
            ' width="400" height="400" viewBox="0 0 400 400">',
            '<defs>',
                '<linearGradient id="bg" x1="0%" y1="0%" x2="100%" y2="100%">',
                    '<stop offset="0%"   style="stop-color:#060910"/>',
                    '<stop offset="100%" style="stop-color:#1a1040"/>',
                '</linearGradient>',
                '<linearGradient id="ac" x1="0%" y1="0%" x2="100%" y2="0%">',
                    '<stop offset="0%"   style="stop-color:#6366f1"/>',
                    '<stop offset="100%" style="stop-color:#06b6d4"/>',
                '</linearGradient>',
            '</defs>',
            '<rect width="400" height="400" fill="url(#bg)" rx="20"/>',
            '<rect width="400" height="5" fill="url(#ac)"/>',
            '<circle cx="200" cy="155" r="68"',
            ' fill="none" stroke="url(#ac)" stroke-width="2" opacity="0.5"/>',
            '<circle cx="200" cy="155" r="58"',
            ' fill="#111827" stroke="#6366f1" stroke-width="1.5"/>',
            '<text x="200" y="174" font-size="52"',
            ' text-anchor="middle" dominant-baseline="middle"',
            ' fill="#6366f1">&#x2713;</text>',
            '<text x="200" y="252"',
            ' font-family="Arial,sans-serif" font-size="22" font-weight="bold"',
            ' fill="url(#ac)" text-anchor="middle">VoteVerse</text>',
            '<text x="200" y="278"',
            ' font-family="Arial,sans-serif" font-size="11" fill="#94a3b8"',
            ' text-anchor="middle" letter-spacing="3">VOTER BADGE</text>',
            '<line x1="60" y1="295" x2="340" y2="295"',
            ' stroke="#6366f1" stroke-width="0.5" opacity="0.4"/>',
            '<text x="200" y="317"',
            ' font-family="Arial,sans-serif" font-size="10" fill="#94a3b8"',
            ' text-anchor="middle">',
            _truncateStr(badge.electionTitle, 38),
            '</text>',
            '<text x="200" y="338"',
            ' font-family="Arial,sans-serif" font-size="12" font-weight="bold"',
            ' fill="#f1f5f9" text-anchor="middle">Voted: ',
            _truncateStr(badge.candidateName, 25),
            '</text>',
            '<text x="200" y="376"',
            ' font-family="Arial,sans-serif" font-size="9" fill="#4b5563"',
            ' text-anchor="middle">Token #',
            _toString(tokenId),
            ' | On-Chain NFT</text>',
            '<rect y="395" width="400" height="5" fill="url(#ac)"/>',
            '</svg>'
        ));
    }

    function _truncateStr(string memory str, uint256 maxLen)
        internal pure returns (string memory)
    {
        bytes memory b = bytes(str);
        if (b.length <= maxLen) return str;
        bytes memory truncated = new bytes(maxLen - 3);
        for (uint256 i = 0; i < maxLen - 3; i++) {
            truncated[i] = b[i];
        }
        return string(abi.encodePacked(truncated, "..."));
    }

    // ============================================================
    // View Functions (all free to call - no gas)
    // ============================================================

    function getElection(uint256 _electionId)
        external view validElection(_electionId)
        returns (Election memory)
    {
        return elections[_electionId];
    }

    function getCandidate(uint256 _electionId, uint256 _candidateId)
        external view validElection(_electionId)
        returns (Candidate memory)
    {
        require(
            _candidateId > 0 && _candidateId <= elections[_electionId].candidateCount,
            "VoteVerse: Invalid candidate ID"
        );
        return candidates[_electionId][_candidateId];
    }

    function getAllCandidates(uint256 _electionId)
        external view validElection(_electionId)
        returns (Candidate[] memory)
    {
        uint256 count = elections[_electionId].candidateCount;
        Candidate[] memory all = new Candidate[](count);
        for (uint256 i = 1; i <= count; i++) {
            all[i - 1] = candidates[_electionId][i];
        }
        return all;
    }

    function getAllElections() external view returns (Election[] memory) {
        Election[] memory all = new Election[](electionCount);
        for (uint256 i = 1; i <= electionCount; i++) {
            all[i - 1] = elections[i];
        }
        return all;
    }

    function isElectionOpen(uint256 _electionId)
        external view validElection(_electionId)
        returns (bool)
    {
        Election storage e = elections[_electionId];
        return (
            e.isActive &&
            block.timestamp >= e.startTime &&
            block.timestamp <= e.endTime
        );
    }

    function getWinner(uint256 _electionId)
        public view validElection(_electionId)
        returns (uint256 winnerId)
    {
        uint256 highest = 0;
        winnerId = 0;
        for (uint256 i = 1; i <= elections[_electionId].candidateCount; i++) {
            if (candidates[_electionId][i].voteCount > highest) {
                highest  = candidates[_electionId][i].voteCount;
                winnerId = i;
            }
        }
    }

    function getResults(uint256 _electionId)
        external view validElection(_electionId)
        returns (
            string[] memory names,
            uint256[] memory voteCounts,
            uint256 total
        )
    {
        uint256 count = elections[_electionId].candidateCount;
        names      = new string[](count);
        voteCounts = new uint256[](count);
        for (uint256 i = 1; i <= count; i++) {
            names[i - 1]      = candidates[_electionId][i].name;
            voteCounts[i - 1] = candidates[_electionId][i].voteCount;
        }
        total = elections[_electionId].totalVotes;
    }

    function getRemainingTime(uint256 _electionId)
        external view validElection(_electionId)
        returns (uint256)
    {
        if (block.timestamp >= elections[_electionId].endTime) return 0;
        return elections[_electionId].endTime - block.timestamp;
    }

    function getVoterInfo(uint256 _electionId, address _voter)
        external view validElection(_electionId)
        returns (bool voted, uint256 candidateVotedFor)
    {
        voted             = hasVoted[_electionId][_voter];
        candidateVotedFor = voted ? voterChoice[_electionId][_voter] : 0;
    }

    function getElectionStatus(uint256 _electionId)
        external view validElection(_electionId)
        returns (string memory)
    {
        Election storage e = elections[_electionId];
        if (e.resultsFinalized)            return "Finalized";
        if (!e.isActive)                   return "Inactive";
        if (block.timestamp < e.startTime) return "Upcoming";
        if (block.timestamp > e.endTime)   return "Ended - Awaiting Finalization";
        return "Active";
    }

    // ============================================================
    // View Functions: NFT / Badge Helpers
    // ============================================================

    function getVoterBadgeToken(uint256 _electionId, address _voter)
        external view returns (uint256)
    {
        return voterBadgeToken[_electionId][_voter];
    }

    function getBadgesOfVoter(address _voter)
        external view returns (uint256[] memory tokenIds)
    {
        uint256 balance = balanceOf(_voter);
        tokenIds = new uint256[](balance);
        uint256 idx = 0;
        for (uint256 i = 1; i <= totalTokensMinted; i++) {
            if (ownerOf(i) == _voter) {
                tokenIds[idx] = i;
                idx++;
                if (idx == balance) break;
            }
        }
    }

    function getBadgeInfo(uint256 tokenId)
        external view returns (VoterBadge memory)
    {
        require(ownerOf(tokenId) != address(0), "VoteVerse: Token does not exist");
        return voterBadges[tokenId];
    }
}
