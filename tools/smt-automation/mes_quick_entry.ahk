; ============================================================================
; SMT MES / ERP Rapid Kitting & Reel Entry Helper (AutoHotkey v2)
; Author: Pham Ngoc Hai — SMT Operations & Automation Toolkit
; ============================================================================
#Requires AutoHotkey v2.0
#SingleInstance Force

global LineCode := "SMT-LINE-02"
global OperatorId := "OP-PNH"
global StepDelayMs := 85

; Ctrl+Alt+K — Paste structured kitting row from clipboard (PartNo<Tab>Lot<Tab>Qty)
^!k:: {
    raw := Trim(A_Clipboard)
    if (raw = "") {
        ToolTip("Clipboard is empty — copy a kitting row first.")
        SetTimer(() => ToolTip(), -1800)
        return
    }

    fields := StrSplit(raw, "`t")
    if (fields.Length < 3) {
        ToolTip("Expected 3 tab-separated fields: PartNo, ReelLot, Qty")
        SetTimer(() => ToolTip(), -2200)
        return
    }

    partNo := Trim(fields[1])
    reelLot := Trim(fields[2])
    qty := RegExReplace(Trim(fields[3]), "[^\d]", "")

    ; Sequence aligned with standard factory MES material issuance dialog
    SendText(LineCode)
    Send("{Tab}")
    Sleep(StepDelayMs)

    SendText(partNo)
    Send("{Tab}")
    Sleep(StepDelayMs)

    SendText(reelLot)
    Send("{Tab}")
    Sleep(StepDelayMs)

    SendText(qty)
    Send("{Tab}")
    Sleep(StepDelayMs)

    SendText(OperatorId)
    Send("{Enter}")

    ToolTip("Issued: " partNo " (" qty " pcs) -> " LineCode)
    SetTimer(() => ToolTip(), -1600)
}

; Ctrl+Alt+D — Stamp standardized shift handoff timestamp (YYYY-MM-DD HH:mm)
^!d:: {
    SendText(FormatTime(A_Now, "yyyy-MM-dd HH:mm") " | " LineCode " | ")
}

; Ctrl+Alt+P — Pause / resume hotkeys safely while typing outside MES
^!p:: {
    Suspend(-1)
    state := A_IsSuspended ? "PAUSED" : "ACTIVE"
    ToolTip("SMT Macro Helper: " state)
    SetTimer(() => ToolTip(), -1400)
}
