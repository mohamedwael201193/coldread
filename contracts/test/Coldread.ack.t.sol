// SPDX-License-Identifier: MIT
pragma solidity 0.8.28;

import "./Base.t.sol";

/// @notice ackRelease() error paths and happy paths (plan §5.3).
contract AckTest is Base {
    /// @dev Job 1 committed with app 2 released.
    function _released() internal {
        _job1Committed();
        _release(1, 2);
    }

    function testAckPanelSuccess() public {
        _released();
        _ack(1, 2, 0, true);
        assertEq(cold.acks(_appId(1, 2), 0), 1);
    }

    function testAckEmployerSuccess() public {
        _released();
        _ack(1, 2, 3, true); // signerIdx == n is the employer
        assertEq(cold.acks(_appId(1, 2), 3), 1);
    }

    function testAckNotOk() public {
        _released();
        _ack(1, 2, 1, false); // ok=false records 2 (disagree)
        assertEq(cold.acks(_appId(1, 2), 1), 2);
    }

    function testAckAllSigners() public {
        _released();
        _ack(1, 2, 0, true);
        _ack(1, 2, 1, true);
        _ack(1, 2, 2, false);
        _ack(1, 2, 3, true);
        assertEq(cold.acks(_appId(1, 2), 0), 1);
        assertEq(cold.acks(_appId(1, 2), 1), 1);
        assertEq(cold.acks(_appId(1, 2), 2), 2);
        assertEq(cold.acks(_appId(1, 2), 3), 1);
    }

    function testAckUnknownApp() public {
        _released();
        string memory base = "acks/j1_a2_s0_true";
        _expectRevertSel(
            abi.encodeCall(
                cold.ackRelease, (bytes32(uint256(0x8888)), 0, true, T0 + 30000, _bytes(string.concat(base, ".ackSig")))
            ),
            Coldread.UnknownApp.selector
        );
    }

    function testAckNotReleased() public {
        _job1Committed(); // app 2 shortlisted but not released
        string memory base = "acks/j1_a2_s0_true";
        _expectRevertSel(
            abi.encodeCall(
                cold.ackRelease, (_appId(1, 2), 0, true, T0 + 30000, _bytes(string.concat(base, ".ackSig")))
            ),
            Coldread.NotReleased.selector
        );
    }

    function testAckBadSigner() public {
        _released();
        string memory base = "acks/j1_a2_s0_true";
        _expectRevertSel(
            abi.encodeCall(
                cold.ackRelease, (_appId(1, 2), 4, true, T0 + 30000, _bytes(string.concat(base, ".ackSig")))
            ),
            Coldread.BadAckSigner.selector
        );
    }

    function testAckTwice() public {
        _released();
        _ack(1, 2, 0, true);
        string memory base = "acks/j1_a2_s0_true";
        _expectRevertSel(
            abi.encodeCall(
                cold.ackRelease, (_appId(1, 2), 0, true, T0 + 30000, _bytes(string.concat(base, ".ackSig")))
            ),
            Coldread.AlreadyAcked.selector
        );
    }

    function testAckSigExpired() public {
        _released();
        string memory base = "acks/j1_a2_s0_true";
        _expectRevertSel(
            abi.encodeCall(cold.ackRelease, (_appId(1, 2), 0, true, T0, _bytes(string.concat(base, ".ackSig")))),
            Coldread.SigExpired.selector
        );
    }

    function testAckBadSignature() public {
        _released();
        // Member 1's ack signature presented as member 0's ack.
        _expectRevert(
            abi.encodeCall(
                cold.ackRelease, (_appId(1, 2), 0, true, T0 + 30000, _bytes("acks/j1_a2_s1_true.ackSig"))
            ),
            abi.encodeWithSelector(Coldread.BadSignature.selector, _panelAddr(0))
        );
    }

    function testAckWrongOkFlag() public {
        _released();
        // Member 0's ack signature for ok=false presented with ok=true: the
        // digest binds the ok flag, so verification must fail.
        _expectRevert(
            abi.encodeCall(
                cold.ackRelease, (_appId(1, 2), 0, true, T0 + 30000, _bytes("acks/j1_a2_s0_false.ackSig"))
            ),
            abi.encodeWithSelector(Coldread.BadSignature.selector, _panelAddr(0))
        );
    }
}
