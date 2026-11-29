// SPDX-License-Identifier: MIT
pragma solidity 0.8.28;

import "./Base.t.sol";

/// @notice release() error paths and happy paths (plan §5.3).
contract ReleaseTest is Base {
    function testReleaseSuccess() public {
        _job1Committed();
        (uint64 appliedBlock, uint64 committedBlock,, bool okBefore) = cold.orderingProof(_appId(1, 2));
        assertFalse(okBefore);
        _release(1, 2);
        Coldread.App memory app = cold.getApp(_appId(1, 2));
        assertEq(uint256(app.status), uint256(Coldread.AppStatus.Released));
        assertEq(app.envHash, _b32("applies/j1_a2.envHash"));
        (uint64 appliedBlock2, uint64 committedBlock2, uint64 releasedBlock, bool ok) = cold.orderingProof(_appId(1, 2));
        assertTrue(appliedBlock2 < committedBlock2);
        assertTrue(committedBlock < releasedBlock);
        assertTrue(ok);
    }

    function testReleaseUnknownApp() public {
        _job1Committed();
        string memory base = _applyPath(1, 2, "");
        _expectRevertSel(
            abi.encodeCall(
                cold.release,
                (
                    bytes32(uint256(0x9999)),
                    _bytes(string.concat(base, "envelope")),
                    T0 + 20000,
                    _bytes(string.concat(base, "releaseSig"))
                )
            ),
            Coldread.UnknownApp.selector
        );
    }

    function testReleaseBeforeCommit() public {
        _job1Review(6); // job in Review, shortlist not committed yet
        string memory base = _applyPath(1, 2, "");
        _expectRevertSel(
            abi.encodeCall(
                cold.release,
                (
                    _appId(1, 2),
                    _bytes(string.concat(base, "envelope")),
                    T0 + 20000,
                    _bytes(string.concat(base, "releaseSig"))
                )
            ),
            Coldread.BeforeCommit.selector
        );
    }

    function testReleaseNotShortlisted() public {
        _job1Committed();
        string memory base = _applyPath(1, 1, ""); // app 1 is Applied, not shortlisted
        _expectRevertSel(
            abi.encodeCall(
                cold.release,
                (
                    _appId(1, 1),
                    _bytes(string.concat(base, "envelope")),
                    T0 + 20000,
                    _bytes(string.concat(base, "releaseSig"))
                )
            ),
            Coldread.NotShortlisted.selector
        );
    }

    function testReleaseWindowClosed() public {
        _job1Committed();
        vm.warp(cold.getJob(1).revealDeadline + 1);
        string memory base = _applyPath(1, 2, "");
        _expectRevertSel(
            abi.encodeCall(
                cold.release,
                (
                    _appId(1, 2),
                    _bytes(string.concat(base, "envelope")),
                    T0 + 20000,
                    _bytes(string.concat(base, "releaseSig"))
                )
            ),
            Coldread.RevealWindowClosed.selector
        );
    }

    function testReleaseSameBlock() public {
        _job1Committed();
        uint64 committedBlock = cold.getJob(1).committedBlock;
        string memory base = _applyPath(1, 2, "");
        _allowFixture(_appPkPath(2), string.concat(base, "releaseSig"), _b32(string.concat(base, "releaseDigest")));
        // Roll to committedBlock - 1: the release call lands strictly
        // before the commit block, so the block.number <= committedBlock
        // rule must fire. (Foundry does not advance block.number per call;
        // the call lands exactly at the rolled-to block.)
        vm.roll(committedBlock - 1);
        _expectRevertSel(
            abi.encodeCall(
                cold.release,
                (
                    _appId(1, 2),
                    _bytes(string.concat(base, "envelope")),
                    T0 + 20000,
                    _bytes(string.concat(base, "releaseSig"))
                )
            ),
            Coldread.BeforeCommit.selector
        );
    }

    function testReleaseAtCommitBlock() public {
        _job1Committed();
        uint64 committedBlock = cold.getJob(1).committedBlock;
        string memory base = _applyPath(1, 2, "");
        _allowFixture(_appPkPath(2), string.concat(base, "releaseSig"), _b32(string.concat(base, "releaseDigest")));
        // Roll to exactly committedBlock: the release call lands IN the
        // commit block, so the <= rule must fire here too (the < variant
        // would let it through). This is the boundary the previous test
        // (committedBlock - 1) never exercised.
        vm.roll(committedBlock);
        _expectRevertSel(
            abi.encodeCall(
                cold.release,
                (
                    _appId(1, 2),
                    _bytes(string.concat(base, "envelope")),
                    T0 + 20000,
                    _bytes(string.concat(base, "releaseSig"))
                )
            ),
            Coldread.BeforeCommit.selector
        );
    }

    function testReleaseSigExpired() public {
        _job1Committed();
        string memory base = _applyPath(1, 2, "");
        _expectRevertSel(
            abi.encodeCall(
                cold.release,
                (_appId(1, 2), _bytes(string.concat(base, "envelope")), T0, _bytes(string.concat(base, "releaseSig")))
            ),
            Coldread.SigExpired.selector
        );
    }

    function testReleaseBadSizeTooSmall() public {
        _job1Committed();
        string memory base = _applyPath(1, 2, "");
        bytes memory tiny = new bytes(100); // min is 56 + 4*1632 = 6584
        _expectRevert(
            abi.encodeCall(cold.release, (_appId(1, 2), tiny, T0 + 20000, _bytes(string.concat(base, "releaseSig")))),
            abi.encodeWithSelector(Coldread.BadSize.selector, uint8(6))
        );
    }

    function testReleaseBadSizeTooLarge() public {
        _job1Committed();
        string memory base = _applyPath(1, 2, "");
        bytes memory huge = new bytes(14 * 1024 + 1); // max is 14 KB
        _expectRevert(
            abi.encodeCall(cold.release, (_appId(1, 2), huge, T0 + 20000, _bytes(string.concat(base, "releaseSig")))),
            abi.encodeWithSelector(Coldread.BadSize.selector, uint8(6))
        );
    }

    function testReleaseBadSignature() public {
        _job1Committed();
        string memory base = _applyPath(1, 2, "");
        // Applicant 5's release signature presented for applicant 2's release.
        _expectRevert(
            abi.encodeCall(
                cold.release,
                (_appId(1, 2), _bytes(string.concat(base, "envelope")), T0 + 20000, _bytes("applies/j1_a5.releaseSig"))
            ),
            abi.encodeWithSelector(Coldread.BadSignature.selector, _appAddr(2))
        );
    }

    function testReleaseTwice() public {
        _job1Committed();
        _release(1, 2);
        string memory base = _applyPath(1, 2, "");
        _expectRevertSel(
            abi.encodeCall(
                cold.release,
                (
                    _appId(1, 2),
                    _bytes(string.concat(base, "envelope")),
                    T0 + 20000,
                    _bytes(string.concat(base, "releaseSig"))
                )
            ),
            Coldread.NotShortlisted.selector
        );
    }

    function testReleaseOtherShortlistedApp() public {
        _job1Committed();
        _release(1, 5);
        assertEq(uint256(cold.getApp(_appId(1, 5)).status), uint256(Coldread.AppStatus.Released));
        _release(1, 9);
        assertEq(uint256(cold.getApp(_appId(1, 9)).status), uint256(Coldread.AppStatus.Released));
    }
}
