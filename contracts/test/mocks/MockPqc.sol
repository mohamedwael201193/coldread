// SPDX-License-Identifier: MIT
pragma solidity 0.8.28;

/// @notice Mock of the 0x0a01 pqcVerify precompile for tests.
/// @dev Accepts ONLY (pk, sig, msg) triples registered via `allow`.
///      This is deliberately not a return-true mock.
contract MockPqcVerify {
    mapping(bytes32 => bool) public allowed;

    function allow(bytes calldata pk, bytes calldata sig, bytes calldata message) external {
        allowed[keccak256(abi.encode(pk, sig, message))] = true;
    }

    function pqcVerify(bytes calldata pk, bytes calldata sig, bytes calldata message) external view returns (bool) {
        if (pk.length != 2592 || sig.length != 4627) return false;
        return allowed[keccak256(abi.encode(pk, sig, message))];
    }
}

/// @notice Mock of the 0x0a02 pqcKeyStatus precompile for tests.
contract MockPqcKeys {
    struct Entry {
        bool present;
        bool registered;
        uint8 algoId;
        bytes pubkey;
        bool possessionProven;
    }

    mapping(address => Entry) public entries;

    function setKey(address account, bool registered, uint8 algoId, bytes calldata pubkey, bool possessionProven)
        external
    {
        entries[account] = Entry(true, registered, algoId, pubkey, possessionProven);
    }

    function clearKey(address account) external {
        delete entries[account];
    }

    function pqcKeyStatus(address account)
        external
        view
        returns (bool registered, uint8 algoId, bytes memory pubkey, bool possessionProven)
    {
        Entry storage e = entries[account];
        if (!e.present) return (false, 0, "", false);
        return (e.registered, e.algoId, e.pubkey, e.possessionProven);
    }
}

/// @notice Mock returning caller-controlled raw bytes from pqcKeyStatus,
///         for malformed-layout tests (short, bad offset, trailing bytes).
/// @dev Returns `ret` VERBATIM via a fallback (no ABI re-encoding), so the
///      decoder sees exactly the bytes the test set. `setReturn` takes the
///      full returndata: abi.encode(registered, algoId, pubkey,
///      possessionProven) for a well-formed reply. `doRevert` makes the
///      precompile call fail (staticcall success == false).
contract RawMockPqcKeys {
    bytes public ret;
    bool public doRevert;

    function setReturn(bytes calldata data) external {
        ret = data;
    }

    function setRevert(bool r) external {
        doRevert = r;
    }

    fallback() external {
        bytes memory d = ret;
        if (doRevert) {
            assembly {
                revert(0, 0)
            }
        }
        assembly {
            return(add(d, 32), mload(d))
        }
    }
}

/// @notice Mock that always reverts on pqcVerify (precompile failure path).
contract RevertingMockPqcVerify {
    function pqcVerify(bytes calldata, bytes calldata, bytes calldata) external pure returns (bool) {
        revert("mock verify failure");
    }
}
