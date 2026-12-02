// SPDX-License-Identifier: MIT
pragma solidity 0.8.28;

import "./Base.t.sol";

/// @notice Edge cases raised by the QCAI Stage 2 report (indexing and
///         the `jobAppIds` view). See docs/AUDIT.md, "Stage 2".
contract Stage2Test is Base {
    /// A panel above the 5-member cap is refused by _checkJobParams before
    /// _checkJobKeys indexes anything, so no loop runs over an oversize panel.
    function testCreatePanelTooLarge() public {
        Coldread.JobParams memory p = _jobParams(1);
        address[] memory panel = new address[](6);
        bytes32[] memory kem = new bytes32[](6);
        for (uint256 i; i < 5; i++) {
            panel[i] = _panelAddr(i);
            kem[i] = _b32(string.concat("actors/panel", vm.toString(i), ".kemHash"));
        }
        panel[5] = _appAddr(1);
        kem[5] = bytes32(uint256(0xBEEF));
        p.panel = panel;
        p.panelKemHash = kem;
        _expectRevertSel(
            abi.encodeCall(cold.createJob, (p, _meta(1), _bytes("jobs/job1.createSig"))), Coldread.PanelSize.selector
        );
    }

    /// A panelKemHash array of a different length than the panel is refused too.
    function testCreateKemHashLengthMismatch() public {
        Coldread.JobParams memory p = _jobParams(1);
        bytes32[] memory kem = new bytes32[](p.panel.length + 1);
        p.panelKemHash = kem;
        _expectRevertSel(
            abi.encodeCall(cold.createJob, (p, _meta(1), _bytes("jobs/job1.createSig"))), Coldread.PanelSize.selector
        );
    }

    /// A page size at the application ceiling (250) returns everything; no
    /// transaction calls this view, so the loop costs nobody gas.
    function testJobAppIdsCeilingPageReturnsAll() public {
        _createJob(1);
        _applyMany(1, 12);
        assertEq(cold.jobAppIds(1, 0, 250).length, 12);
        assertEq(cold.jobAppIds(1, 0, 0).length, 0);
    }

    /// Real edge case, documented: offset + limit overflows for an absurd
    /// limit, and the read reverts (Solidity 0.8 checked math) instead of
    /// clamping. It is a view, so nothing is at risk.
    function testJobAppIdsAbsurdLimitReverts() public {
        _createJob(1);
        _applyMany(1, 3);
        (bool ok,) = address(cold).staticcall(abi.encodeCall(cold.jobAppIds, (1, 1, type(uint256).max)));
        assertFalse(ok);
        // Any sane limit works, including one just under the overflow line.
        assertEq(cold.jobAppIds(1, 1, type(uint256).max - 1).length, 2);
    }
}
