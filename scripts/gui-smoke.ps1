# Drives the real ClassiVAR window through the paths that have broken before:
# light/dark switching and its saved preference, gene fill-in suggestions, the
# PVS1 strength guide, and clearing the gene box (which must not wipe the case).
#
# It is deliberately paranoid about focus: it refuses to click or capture unless
# ClassiVAR is verifiably the front window, and captures only the client area.
#
# Controls are found by accessible name, so renaming these means updating the
# script: "Start guided review", "Step 4: Criteria*", "theme: Dark", "*PVS1:*not applied*", "PVS1 Very
# strong:*", "PVS1 strength: Very strong*", "BRCA1". Text boxes are found by
# their aria labels. The script never calls the gene sources, so it runs
# offline; the live source tests cover the network.
#
# Usage (Windows):
#   powershell -ExecutionPolicy Bypass -File scripts/gui-smoke.ps1
#   powershell -ExecutionPolicy Bypass -File scripts/gui-smoke.ps1 -Exe path\to\classivar.exe
# Screenshots are written to %TEMP%\classivar-smoke and the paths are printed.
param(
    [switch]$SettingsOnly,
    [string]$Exe = "",
    [string]$OutDir = (Join-Path $env:TEMP "classivar-smoke")
)

$ErrorActionPreference = 'Stop'
if ([string]::IsNullOrWhiteSpace($Exe)) {
    $root = Split-Path $PSScriptRoot -Parent
    $Exe = Join-Path $root "target\debug\classivar.exe"
}
if (-not (Test-Path $Exe)) { throw "ClassiVAR executable not found: $Exe (run: cargo build -p classivar)" }
New-Item -ItemType Directory -Force -Path $OutDir | Out-Null

Add-Type -AssemblyName UIAutomationClient
Add-Type -AssemblyName UIAutomationTypes
Add-Type -AssemblyName System.Drawing
Add-Type -AssemblyName System.Windows.Forms
Add-Type -AssemblyName Microsoft.VisualBasic
Add-Type @"
using System;
using System.Runtime.InteropServices;
public static class ClassiVarSmokeWin {
  [DllImport("user32.dll")] public static extern bool SetForegroundWindow(IntPtr h);
  [DllImport("user32.dll")] public static extern bool ShowWindow(IntPtr h, int cmd);
  [DllImport("user32.dll")] public static extern IntPtr GetForegroundWindow();
  [DllImport("user32.dll")] public static extern bool GetClientRect(IntPtr h, out RECT r);
  [DllImport("user32.dll")] public static extern bool ClientToScreen(IntPtr h, ref POINT p);
  [DllImport("user32.dll")] public static extern void keybd_event(byte vk, byte scan, uint flags, UIntPtr extra);
  [DllImport("user32.dll")] public static extern bool SetCursorPos(int x, int y);
  [DllImport("user32.dll")] public static extern void mouse_event(uint flags, uint dx, uint dy, uint data, UIntPtr extra);
  [DllImport("user32.dll")] public static extern bool SetWindowPos(IntPtr hWnd, IntPtr hWndInsertAfter, int X, int Y, int cx, int cy, uint uFlags);
  [StructLayout(LayoutKind.Sequential)] public struct RECT { public int Left, Top, Right, Bottom; }
  [StructLayout(LayoutKind.Sequential)] public struct POINT { public int X, Y; }
}
"@

$settings = Join-Path $env:APPDATA "ClassiVAR\settings.txt"
$hadSettings = Test-Path $settings
$originalSettings = if ($hadSettings) { Get-Content $settings -Raw } else { $null }
# Start from a known state: the smoke test checks light -> dark -> light.
New-Item -ItemType Directory -Force -Path (Split-Path $settings) | Out-Null
Set-Content -Path $settings -Value "theme=light" -NoNewline

$proc = Start-Process -FilePath $Exe -PassThru
try {
    for ($i = 0; $i -lt 150; $i++) {
        Start-Sleep -Milliseconds 200
        $proc.Refresh()
        if ($proc.MainWindowHandle -ne 0) { break }
    }
    $h = $proc.MainWindowHandle
    if ($h -eq 0) { throw "ClassiVAR did not open a window" }
    # The app opens maximized; the checks below assume its restored 1240 x 900 window.
    [ClassiVarSmokeWin]::ShowWindow($h, 9) | Out-Null
    Start-Sleep -Milliseconds 600
    $shots = @()

    function Focus-App {
        for ($i = 0; $i -lt 20; $i++) {
            if ([ClassiVarSmokeWin]::GetForegroundWindow() -eq $h) { return }
            try { [Microsoft.VisualBasic.Interaction]::AppActivate($proc.Id) } catch {}
            [ClassiVarSmokeWin]::ShowWindow($h, 9) | Out-Null
            [ClassiVarSmokeWin]::keybd_event(0x12, 0, 0, [UIntPtr]::Zero)
            [ClassiVarSmokeWin]::SetForegroundWindow($h) | Out-Null
            [ClassiVarSmokeWin]::keybd_event(0x12, 0, 2, [UIntPtr]::Zero)
            Start-Sleep -Milliseconds 250
        }
        throw "ClassiVAR is not the front window; refusing to act"
    }
    function Root { [System.Windows.Automation.AutomationElement]::FromHandle($h) }
    function Button-Condition([string]$name) {
        New-Object System.Windows.Automation.AndCondition(
            (New-Object System.Windows.Automation.PropertyCondition(
                [System.Windows.Automation.AutomationElement]::ControlTypeProperty,
                [System.Windows.Automation.ControlType]::Button)),
            (New-Object System.Windows.Automation.PropertyCondition(
                [System.Windows.Automation.AutomationElement]::NameProperty, $name)))
    }
    function Find-Button([string]$name) {
        for ($i = 0; $i -lt 25; $i++) {
            $el = (Root).FindFirst([System.Windows.Automation.TreeScope]::Descendants, (Button-Condition $name))
            if ($null -ne $el) { return $el }
            Start-Sleep -Milliseconds 150
        }
        throw "button not found: $name"
    }
    function Find-Button-Like([string]$name) {
        for ($i = 0; $i -lt 25; $i++) {
            $buttons = (Root).FindAll(
                [System.Windows.Automation.TreeScope]::Descendants,
                (New-Object System.Windows.Automation.PropertyCondition(
                    [System.Windows.Automation.AutomationElement]::ControlTypeProperty,
                    [System.Windows.Automation.ControlType]::Button)))
            $hit = @($buttons | Where-Object { $_.Current.Name -like $name })
            if ($hit.Count -gt 0) { return $hit[0] }
            Start-Sleep -Milliseconds 150
        }
        # Show the buttons that start with the same word, so a wrong name is easy to spot.
        $first = $name.Split(' ')[0].TrimEnd(':').TrimEnd('*')
        $seen = @($buttons | ForEach-Object { $_.Current.Name } | Where-Object { $_ -like "$first*" }) -join " | "
        throw "button not found like: $name. Names that start with '$first': $seen"
    }
    # Where the criteria list sits on screen. The pane header is the "Evidence" head
    # plus the criteria bar and the tab row; below ~210 px is scrollable content
    # (tabs first, then helper cards, then the codes). A row above that line is hidden.
    # Where the criteria list is. Today's evidence uses the review layout: the list is the
    # wide left column under the case bar, and its header holds the Guided/Free switch.
    # An earlier report keeps the older layout, with the list as a sheet at the right.
    function Get-ListArea {
        $client = New-Object ClassiVarSmokeWin+RECT
        [ClassiVarSmokeWin]::GetClientRect($h, [ref]$client) | Out-Null
        $origin = New-Object ClassiVarSmokeWin+POINT
        [ClassiVarSmokeWin]::ClientToScreen($h, [ref]$origin) | Out-Null
        $bottom = $origin.Y + $client.Bottom
        $switch = (Root).FindFirst([System.Windows.Automation.TreeScope]::Descendants, (Button-Condition "Free review: every criterion by kind"))
        if ($switch) {
            $head = $switch.Current.BoundingRectangle
            $top = [int]($head.Y + $head.Height + 24)
            $left = $origin.X + 16
            $right = [int]($head.X + $head.Width + 24)
        } else {
            $top = $origin.Y + 210
            $listWidth = [math]::Min(465, [math]::Max(340, $client.Right * 0.36))
            $left = $origin.X + $client.Right - $listWidth
            $right = $origin.X + $client.Right
        }
        return [pscustomobject]@{
            Top = $top; Bottom = $bottom; Left = $left; Right = $right
            PointerX = [int](($left + $right) / 2); PointerY = [int](($top + $bottom) / 2)
        }
    }
    # Page keys scroll the pane under the pointer, so put the pointer over the list first.
    function Point-At-List {
        $a = Get-ListArea
        [ClassiVarSmokeWin]::SetCursorPos($a.PointerX, $a.PointerY) | Out-Null
    }
    # The result pane scrolls with the same keys when the pointer is over it.
    function Point-At-Result([int]$y = 520) {
        $origin = New-Object ClassiVarSmokeWin+POINT
        [ClassiVarSmokeWin]::ClientToScreen($h, [ref]$origin) | Out-Null
        $client = New-Object ClassiVarSmokeWin+RECT
        [ClassiVarSmokeWin]::GetClientRect($h, [ref]$client) | Out-Null
        # In the review layout the result is the column right of the list; otherwise it is at the left.
        $list = Get-ListArea
        $x = if ($list.Right -lt $origin.X + $client.Right - 200) { $list.Right + 150 } else { $origin.X + 150 }
        [ClassiVarSmokeWin]::SetCursorPos([int]$x, [int]($origin.Y + $y)) | Out-Null
    }
    # A click on a button whose centre is below the window does nothing. Like a
    # person would, scroll the pane the control belongs to (Page Up or Page Down
    # with the pointer over it) until the centre is on screen. This is only a safety
    # net for the generic click helpers: a row of the criteria list can also hide
    # under the pane header, and Scroll-To-Button (which knows where the list
    # starts) is used for those.
    function Bring-Into-View($el) {
        for ($i = 0; $i -lt 10; $i++) {
            $r = $el.Current.BoundingRectangle
            $area = Get-ListArea
            if (($r.Y + $r.Height / 2) -le $area.Bottom) { return }
            # The control may be in the criteria list or in the result pane ("Remove
            # record" is in the history table). Scrolling the wrong pane does nothing.
            $x = $r.X + $r.Width / 2
            if ($x -ge $area.Left -and $x -le $area.Right) { Point-At-List } else { Point-At-Result $area.PointerY }
            Press-Key "{PGDN}"
        }
    }
    function Invoke-Element($el) {
        Bring-Into-View $el
        $done = $false
        foreach ($pattern in @([System.Windows.Automation.InvokePattern]::Pattern, [System.Windows.Automation.TogglePattern]::Pattern)) {
            if ($done) { break }
            try {
                $action = $el.GetCurrentPattern($pattern)
                if ($pattern -eq [System.Windows.Automation.InvokePattern]::Pattern) { $action.Invoke() } else { $action.Toggle() }
                $done = $true
            } catch {}
        }
        # A pressed-state button offers Toggle instead of Invoke; both are tried above.
        if (-not $done) {
            # Some custom-drawn buttons do not expose Invoke. Fall back to a real
            # mouse click, but only after checking focus again: a click at a stale
            # position would land in another window.
            Focus-App
            $r = $el.Current.BoundingRectangle
            [ClassiVarSmokeWin]::SetCursorPos([int]($r.X + $r.Width / 2), [int]($r.Y + $r.Height / 2)) | Out-Null
            [ClassiVarSmokeWin]::mouse_event(0x02, 0, 0, 0, [UIntPtr]::Zero)
            [ClassiVarSmokeWin]::mouse_event(0x04, 0, 0, 0, [UIntPtr]::Zero)
        }
        Start-Sleep -Milliseconds 450
    }
    function Click-Button([string]$name) {
        Focus-App
        Invoke-Element (Find-Button $name)
    }
    # A raw click at a point, used only where no control is exposed to automation
    # but a real click still proves the behaviour (the criterion title is plain text).
    function Click-Point([int]$x, [int]$y) {
        Focus-App
        [ClassiVarSmokeWin]::SetCursorPos($x, $y) | Out-Null
        [ClassiVarSmokeWin]::mouse_event(0x02, 0, 0, 0, [UIntPtr]::Zero)
        [ClassiVarSmokeWin]::mouse_event(0x04, 0, 0, 0, [UIntPtr]::Zero)
        Start-Sleep -Milliseconds 450
    }
    # A menu item (the strength menu, the lab menu) may not be exposed as a button,
    # so it is found by its name alone, newest first, since an open menu is drawn last.
    function Choose-Menu-Item([string]$name) {
        Focus-App
        for ($i = 0; $i -lt 25; $i++) {
            $cond = New-Object System.Windows.Automation.PropertyCondition(
                [System.Windows.Automation.AutomationElement]::NameProperty, $name)
            $all = @((Root).FindAll([System.Windows.Automation.TreeScope]::Descendants, $cond))
            if ($all.Count -gt 0) { Invoke-Element $all[-1]; return }
            Start-Sleep -Milliseconds 150
        }
        throw "menu item not found: $name"
    }
    # Pick a strength from a criterion's strength menu.
    function Choose-Strength([string]$code, [string]$strength) {
        Scroll-To-Button "$code strength:*"
        Click-Button-Like "$code strength:*"
        Choose-Menu-Item $strength
    }
    function Click-Button-Like([string]$name) {
        Focus-App
        Invoke-Element (Find-Button-Like $name)
    }
    # A text box is found by its accessible name, which its aria label sets
    # (the placeholder text may differ from that name).
    function Find-Box([string]$placeholder) {
        $cond = New-Object System.Windows.Automation.PropertyCondition(
            [System.Windows.Automation.AutomationElement]::NameProperty, $placeholder)
        # A box that a click just revealed can take a moment to reach the automation tree.
        for ($i = 0; $i -lt 10; $i++) {
            $box = (Root).FindFirst([System.Windows.Automation.TreeScope]::Descendants, $cond)
            if ($null -ne $box) { return $box }
            Start-Sleep -Milliseconds 150
        }
        return $null
    }
    function Gene-Box { return Find-Box "Gene symbol" }
    function Set-GeneText([string]$text) { Set-BoxText "Gene symbol" $text }
    function Press-Key([string]$keys) {
        Focus-App
        [System.Windows.Forms.SendKeys]::SendWait($keys)
        Start-Sleep -Milliseconds 450
    }
    function Press-Escape { Press-Key "{ESC}" }
    function Set-BoxText([string]$placeholder, [string]$text) {
        Focus-App
        $box = Find-Box $placeholder
        # Only what is on screen is in the automation tree. The case form sits at
        # the top of the editor sheet, so a helper's box may be a page further down.
        for ($i = 0; $null -eq $box -and $i -lt 4; $i++) {
            Point-At-List
            Press-Key "{PGDN}"
            $box = Find-Box $placeholder
        }
        if ($null -eq $box) { throw "text box not found: $placeholder" }
        $box.SetFocus()
        Start-Sleep -Milliseconds 200
        Focus-App
        [System.Windows.Forms.SendKeys]::SendWait("^a")
        Start-Sleep -Milliseconds 120
        [System.Windows.Forms.SendKeys]::SendWait("{BACKSPACE}")
        Start-Sleep -Milliseconds 120
        if ($text -ne "") { [System.Windows.Forms.SendKeys]::SendWait($text) }
        Start-Sleep -Milliseconds 650
    }
    # A button outside the visible part of the criteria list (below it, or hidden
    # under the pane header) ignores a click. Like a person would, scroll the list
    # (Page Up or Page Down with the pointer over it) until the button is fully on screen.
    function Scroll-To-Button([string]$name) {
        $previous = -1
        $fineScroll = $false
        for ($i = 0; $i -lt 12; $i++) {
            $r = (Find-Button-Like $name).Current.BoundingRectangle
            $area = Get-ListArea
            # The guided review has a bar at the foot (Previous, Next) that hides what is behind it.
            # With the 60 taken off below, a button must end 20 above that bar.
            $foot = (Root).FindFirst([System.Windows.Automation.TreeScope]::Descendants, (Button-Condition "How classification works"))
            if ($foot) { $area.Bottom = [int]$foot.Current.BoundingRectangle.Y + 40 }
            # Leave a margin at the foot: a button on the very bottom edge can sit
            # under the taskbar, where a click lands outside the app.
            if ($r.Y -ge $area.Top -and ($r.Y + $r.Height) -le ($area.Bottom - 60)) { return }
            # At minimum height a page can jump over the entire clickable area.
            # After passing the button, move one wheel notch at a time.
            if ($r.Y -eq $previous) { return }
            if ($previous -ge $area.Top -and $r.Y -lt $area.Top) { $fineScroll = $true }
            $previous = $r.Y
            Point-At-List
            if ($fineScroll) {
                Focus-App
                $delta = if ($r.Y -lt $area.Top) { 120 } else { -120 }
                $data = [BitConverter]::ToUInt32([BitConverter]::GetBytes([int]$delta), 0)
                [ClassiVarSmokeWin]::mouse_event(0x0800, 0, 0, $data, [UIntPtr]::Zero)
                Start-Sleep -Milliseconds 450
            } elseif ($r.Y -lt $area.Top) { Press-Key "{PGUP}" } else { Press-Key "{PGDN}" }
        }
        throw "could not scroll $name into view at $r (top $($area.Top), bottom $($area.Bottom))"
    }
    # Put the criteria list back at the top, so the next steps start from a known
    # place. The first controls in the list are the category tabs (no helper or guide
    # page may be open); the list is at the top when a tab is below the header.
    function Scroll-List-To-Top {
        for ($i = 0; $i -lt 12; $i++) {
            # A tab's name is "<kind> criteria, N of M applied"; the step bar's "Step 4: Criteria." has no comma.
            $r = (Find-Button-Like "* criteria, *").Current.BoundingRectangle
            if ($r.Y -ge (Get-ListArea).Top) { return }
            Point-At-List
            Press-Key "{PGUP}"
        }
        throw "could not scroll the criteria list to the top"
    }
    # A helper's card sits in the tab of the criteria it sets: open that tab, then the helper.
    function Open-Helper([string]$tab, [string]$name) {
        Scroll-To-Button "$tab criteria*"
        Click-Button-Like "$tab criteria*"
        Scroll-To-Button $name
        $closeName = "Close the " + $name.Substring("Open the ".Length)
        for ($try = 0; $try -lt 3; $try++) {
            if (@(Names | Where-Object { $_ -eq $closeName }).Count -gt 0) { break }
            $r = (Find-Button $name).Current.BoundingRectangle
            Click-Point ([int]($r.X + $r.Width / 2)) ([int]($r.Y + $r.Height / 2))
            if (@(Names | Where-Object { $_ -eq $closeName }).Count -eq 0) { Click-Button $name }
        }
        if (@(Names | Where-Object { $_ -eq $closeName }).Count -eq 0) { throw "helper did not open: $name" }
        # A page opens at its own top (it does not share the list's scroll), so nothing
        # needs scrolling here.
    }
    function Capture([string]$name) {
        Focus-App
        $r = New-Object ClassiVarSmokeWin+RECT
        [ClassiVarSmokeWin]::GetClientRect($h, [ref]$r) | Out-Null
        $p = New-Object ClassiVarSmokeWin+POINT
        $p.X = 0; $p.Y = 0
        [ClassiVarSmokeWin]::ClientToScreen($h, [ref]$p) | Out-Null
        $bmp = New-Object System.Drawing.Bitmap($r.Right, $r.Bottom)
        $g = [System.Drawing.Graphics]::FromImage($bmp)
        $g.CopyFromScreen($p.X, $p.Y, 0, 0, (New-Object System.Drawing.Size($r.Right, $r.Bottom)))
        $path = Join-Path $OutDir "$name.png"
        $bmp.Save($path, [System.Drawing.Imaging.ImageFormat]::Png)
        # A background probe: the window's bare margin at the bottom left, outside
        # every panel, so no row, badge or scroll bar can sit there.
        $c = $bmp.GetPixel(8, $r.Bottom - 8)
        $g.Dispose(); $bmp.Dispose()
        $script:shots += $path
        return [pscustomobject]@{ Path = $path; Background = $c }
    }
    # Light and dark are chosen in the Settings window, which opens in front.
    function Set-Theme([string]$mode) {
        Click-Button "Settings"
        $main = $h
        for ($i = 0; $i -lt 25; $i++) {
            $front = [ClassiVarSmokeWin]::GetForegroundWindow()
            if ($front -ne $main -and $front -ne 0) { break }
            Start-Sleep -Milliseconds 150
        }
        if ($front -eq $main) { throw "Settings did not open in front" }
        $script:h = $front
        Click-Button "theme: $mode"
        Press-Escape
        $script:h = $main
        Focus-App
        Start-Sleep -Milliseconds 400
    }
    function Names {
        return @((Root).FindAll([System.Windows.Automation.TreeScope]::Descendants,
            [System.Windows.Automation.Condition]::TrueCondition) | ForEach-Object { $_.Current.Name })
    }

    Focus-App
    if ($SettingsOnly) {
        Click-Button "Settings"
        $main = $h
        for ($i = 0; $i -lt 25; $i++) {
            $front = [ClassiVarSmokeWin]::GetForegroundWindow()
            if ($front -ne $main -and $front -ne 0) { break }
            Start-Sleep -Milliseconds 150
        }
        $foreground = [System.Windows.Automation.AutomationElement]::FromHandle($front)
        if ($front -eq $main -or $foreground.Current.ProcessId -ne $proc.Id) {
            throw "Settings is not the front ClassiVAR window"
        }
        $h = $front
        $null = Find-Button "number font: Consolas"
        $null = Capture "settings-appearance"
        Click-Button "number font: IBM Plex Mono"
        Click-Button "Layout"
        Click-Button "panel width: Wide"
        Click-Button "chart: Track"
        $null = Capture "settings-layout"
        Click-Button "Reset layout"
        if (-not (Select-String -Path $settings -SimpleMatch "number_font=IBM Plex Mono" -Quiet)) {
            throw "Reset layout lost the selected font"
        }
        Click-Button "Appearance"
        Click-Button "number font: Consolas"
        if (-not (Select-String -Path $settings -SimpleMatch "number_font=System font" -Quiet)) {
            throw "Consolas was not saved"
        }
        Click-Button "theme: Dark"
        Click-Button "Help"
        $null = Capture "settings-help"
        Click-Button "About"
        $null = Capture "settings-about"
        Press-Escape
        $h = $main
        Focus-App
        Write-Host "Settings smoke passed."
        return
    }
    # The first frame can be captured before the window has painted, so wait
    # for a control to appear in the accessibility tree first (it is pushed
    # with the first painted frame), then capture and check the background.
    $null = Find-Button "How classification works"
    $null = Capture "00-start"
    Click-Button "How classification works"
    $null = Find-Button "Close the classification guide"
    $null = Capture "00-guide"
    Click-Button "Close the classification guide"
    # Both routes open step 1, Variant. An empty case has nothing to lose, so
    # "Start a new case" returns to the start screen without asking.
    Click-Button "Start guided review"
    $null = Find-Button "Continue to Condition & gene"
    $null = Capture "00-variant-intake"
    Click-Button "Start a new case"
    Click-Button "Find lab reports"
    $null = Find-Button "Continue to Condition & gene"
    $null = Capture "00-report-intake"
    Click-Button "Start a new case"
    Click-Button "Go straight to the criteria"
    Click-Button-Like "Step 3: Evidence*"
    Click-Button "Add observation"
    Set-BoxText "Observation" "BRCA1 c.5266dup"
    $null = Capture "00-observation"
    Click-Button "Done"
    $null = Find-Button "Edit observation 1"
    Click-Button "Edit observation 1"
    Click-Button "Remove"
    Click-Button "Confirm removal"
    Click-Button-Like "Step 4: Criteria*"
    $null = Find-Button-Like "Save case*"
    $light = Capture "01-light"
    if ($light.Background.R -lt 200) { throw "the app did not start in the light theme" }

    # The comparison card is plain text. Capture the single Supporting case
    # before clearing it so later checks start with no evidence.
    Scroll-To-Button "*BP1:*not applied*"
    Click-Button-Like "*BP1:*not applied*"
    Find-Button-Like "BP1 strength: Supporting*" | Out-Null
    Capture "01b-single-supporting" | Out-Null
    Click-Button-Like "*BP1:*applied*"
    Find-Button-Like "*BP1:*not applied*" | Out-Null
    Point-At-List
    Press-Key "{PGUP}"
    Press-Key "{PGUP}"

    Set-Theme "Dark"
    $dark = Capture "02-dark"
    if ($dark.Background.R -gt 80) { throw "the background did not change from light to dark" }
    $saved = @(Get-Content $settings | Where-Object { $_ -cmatch '^theme=' })
    if ($saved.Count -ne 1 -or $saved[0] -ne "theme=dark") { throw "expected one saved dark theme, got: $saved" }

    # The gene box is on step 2, Condition & gene.
    Click-Button-Like "Step 2: Condition*"
    Set-GeneText "brc"
    $suggest = Capture "03-suggestions"
    Find-Button "BRCA1" | Out-Null
    Find-Button "BRCA2" | Out-Null
    Click-Button "BRCA1"
    $value = (Gene-Box).GetCurrentPattern([System.Windows.Automation.ValuePattern]::Pattern).Current.Value
    if ($value -ne "BRCA1") { throw "the suggestion did not fill the gene box (got '$value')" }
    Click-Button-Like "Step 4: Criteria*"

    # PVS1 asks the gene-level question (Abou Tayoun 2018, Table 1) first, then which situation fits.
    # Open the PVS1 guide. After the guide closes, the list keeps its scroll and the
    # PVS1 row can sit above the visible part, where a click does nothing; scroll to
    # it first. A double click toggles the guide closed again; retry once so a stray
    # repeat from the automation does not fail the run.
    function Open-Pvs1-Guide {
        Scroll-To-Button "*PVS1:*not applied*"
        Click-Button-Like "*PVS1:*not applied*"
        Start-Sleep -Milliseconds 300
        if (@(Names | Where-Object { $_ -like "PVS1 gene level:*" }).Count -eq 0) {
            Click-Button-Like "*PVS1:*not applied*"
        }
    }
    Open-Pvs1-Guide
    if (@(Names | Where-Object { $_ -like "PVS1 Very strong:*" }).Count -ne 0) {
        throw "the PVS1 situations showed before the gene-level question was answered"
    }
    Click-Button "PVS1 gene level: LoF mechanism established"
    $guide = Capture "04-pvs1-guide"
    Find-Button-Like "PVS1 does not apply:*" | Out-Null
    Find-Button-Like "PVS1 Very strong:*" | Out-Null
    # Escape closes the guide without answering it.
    Press-Escape
    if (@(Names | Where-Object { $_ -like "PVS1 Very strong:*" }).Count -ne 0) {
        throw "Escape did not close the PVS1 guide"
    }
    if (@(Names | Where-Object { $_ -like "*PVS1:*applied*" -and $_ -notlike "*not applied*" }).Count -ne 0) {
        throw "Escape applied PVS1 instead of just closing the guide"
    }
    Open-Pvs1-Guide
    Click-Button-Like "PVS1 gene level: LoF mechanism established"
    Find-Button-Like "PVS1 Very strong:*" | Out-Null
    # The first option is visible without scrolling; later ones may be below the fold.
    Click-Button-Like "PVS1 Very strong:*"
    # Choosing an answer applies nothing; the Apply bar at the foot of the guide does.
    Click-Button-Like "Apply PVS1*"
    Find-Button-Like "*PVS1:*applied*" | Out-Null
    Find-Button-Like "PVS1 strength: Very strong*" | Out-Null
    $after = Capture "05-pvs1-applied"

    # The lower part of the result: how the points add up, and the 2015 table.
    # They are drawn, not controls, so this is a capture for the eye.
    Point-At-Result 600
    Press-Key "{PGDN}"
    Press-Key "{PGDN}"
    Capture "05k-result-lower" | Out-Null
    # One page further down: "What would change it", with its outlined bars on the scale.
    Press-Key "{PGDN}"
    Capture "05l-what-if" | Out-Null
    for ($i = 0; $i -lt 4; $i++) { Press-Key "{PGUP}" }

    # The predictor helper turns a REVEL score into PP3 at the published strength.
    Scroll-List-To-Top
    Open-Helper "Computational" "Open the predictor score helper"
    # The score box appears only after the curator chooses a tool.
    Click-Button "REVEL"
    Set-BoxText "Predictor score" "0.95"
    Click-Button-Like "Apply PP3 Strong*"
    # A score between the limits gives no button, and REVEL 0.01 is Strong benign
    # evidence (Pejaver 2022), which BP4 now reaches. PP3 is applied, so BP4 is
    # offered only as a named replacement ("Replace PP3 with BP4 ..." or "Keep PP3").
    Set-BoxText "Predictor score" "0.5"
    if (@(Names | Where-Object { $_ -like "Apply PP3*" -or $_ -like "Apply BP4*" -or $_ -like "Replace PP3 with BP4*" }).Count -ne 0) {
        throw "a score between the limits still offered to apply a criterion"
    }
    Set-BoxText "Predictor score" "0.01"
    Find-Button-Like "Replace PP3 with BP4 Strong*" | Out-Null
    Find-Button-Like "Keep PP3*" | Out-Null
    $predictor = Capture "05b-predictor"
    # Keep sets the proposal aside; Reconsider brings the two answers back.
    Click-Button-Like "Keep PP3*"
    Find-Button "Show the BP4 proposal again" | Out-Null
    if (@(Names | Where-Object { $_ -like "Replace PP3 with BP4*" }).Count -ne 0) {
        throw "a kept proposal still offered the replacement"
    }
    Capture "05b1-kept-proposal" | Out-Null
    Click-Button "Show the BP4 proposal again"
    Find-Button-Like "Replace PP3 with BP4 Strong*" | Out-Null
    # SpliceAI is applied at Supporting only; 0.1 to 0.2 gives nothing (Walker 2023).
    # The paper's table is only for variants outside donor/acceptor +/-1,2, so the
    # helper withholds Apply until the curator confirms that, and it accepts 0 to 1.
    Click-Button "SpliceAI"
    Set-BoxText "Predictor score" "0.9"
    if (@(Names | Where-Object { $_ -like "Apply PP3*" -or $_ -like "Apply BP4*" -or $_ -like "Replace PP3 with BP4*" }).Count -ne 0) {
        throw "SpliceAI offered Apply before its scope was confirmed"
    }
    Scroll-To-Button "Confirm the variant is outside*"
    Click-Button-Like "Confirm the variant is outside*"
    Set-BoxText "Predictor score" "0.9"
    Find-Button-Like "Apply PP3 Supporting*" | Out-Null
    Set-BoxText "Predictor score" "0.15"
    if (@(Names | Where-Object { $_ -like "Apply PP3*" -or $_ -like "Apply BP4*" -or $_ -like "Replace PP3 with BP4*" }).Count -ne 0) {
        throw "a SpliceAI score between 0.1 and 0.2 still offered to apply a criterion"
    }
    Set-BoxText "Predictor score" "1.5"
    if (@(Names | Where-Object { $_ -like "Apply PP3*" -or $_ -like "Apply BP4*" -or $_ -like "Replace PP3 with BP4*" }).Count -ne 0) {
        throw "a SpliceAI score outside 0 to 1 still offered to apply a criterion"
    }
    Set-BoxText "Predictor score" "0.05"
    Find-Button-Like "Replace PP3 with BP4 Supporting*" | Out-Null
    Capture "05b2-spliceai" | Out-Null
    Click-Button "Close the predictor score helper"
    # Back in the list, the applied criterion is visible in its tab.
    Find-Button-Like "*PP3:*applied*" | Out-Null
    Find-Button-Like "PP3 strength: Strong*" | Out-Null

    # The functional helper: controls route, then the OddsPath route.
    Open-Helper "Functional" "Open the functional evidence helper"
    Click-Button "Confirm the assay has normal and abnormal experimental controls and replicates"
    Set-BoxText "Pathogenic validation control count" "6"
    Set-BoxText "Benign validation control count" "6"
    Click-Button-Like "Apply PS3 Moderate*"
    Scroll-To-Button "OddsPath value"
    Click-Button "OddsPath value"
    Set-BoxText "OddsPath value from the assay" "400"
    Find-Button-Like "Apply PS3 Very strong*" | Out-Null
    Set-BoxText "OddsPath value from the assay" "1"
    if (@(Names | Where-Object { $_ -like "Apply PS3*" -or $_ -like "Apply BS3*" }).Count -ne 0) {
        throw "an OddsPath in the indeterminate range still offered to apply a criterion"
    }
    $functional = Capture "05c-functional"
    Click-Button "Close the functional evidence helper"
    Find-Button-Like "*PS3:*applied*" | Out-Null

    # The family and phenotype helper: a yield of 60% earns 3.5 PP4 points and
    # three dominant co-segregations earn 3 PP1 points. The sum, 6.5, is cut to
    # the limit of 5, where the paper allows Strong with Supporting.
    $yieldBox = "Diagnostic yield, percent"
    $countBox = "Informative family member count"
    $variantsBox = "Variants sharing the allele"
    $anyApply = { @(Names | Where-Object { $_ -like "Apply PP1*" -or $_ -like "Apply PP4*" }).Count -ne 0 }
    Open-Helper "Family and cases" "Open the co-segregation and phenotype helper"
    Set-BoxText $yieldBox "60"
    Set-BoxText $countBox "3"
    # PP1 is not counted until the curator says whether other genes can cause the phenotype.
    if (& $anyApply) { throw "PP1 was offered before the question about other genes was answered" }
    # Only one gene causes the phenotype: PP1 is not counted, and only PP4 choices are listed.
    Click-Button "Only this gene causes it"
    Find-Button-Like "Apply PP4 Moderate*" | Out-Null
    if (@(Names | Where-Object { $_ -like "Apply PP1*" }).Count -ne 0) {
        throw "PP1 was offered although only one gene causes the phenotype"
    }
    # Several genes: the pairs of Table 4 appear.
    Click-Button "Several genes can cause it"
    # Plain text is not exposed to automation, so the total (5, "cut to the
    # limit") is read from the screenshot; the two choice buttons are checked here.
    Find-Button-Like "Apply PP1 Supporting + PP4 Strong*" | Out-Null
    Scroll-To-Button "Apply PP1 Strong + PP4 Supporting*"
    $locus = Capture "05e-pp1-pp4"
    Click-Button-Like "Apply PP1 Strong + PP4 Supporting*"
    # Variants sharing an allele: the yield is divided (95.8% / 2 = 47.9%, 2.5 points),
    # and PP1 is refused because the paper's sharing worksheet is not built in.
    Set-BoxText $variantsBox "2"
    if (& $anyApply) { throw "PP1 was offered for variants that share an allele" }
    Set-BoxText $countBox ""
    Set-BoxText $yieldBox "95.8"
    Find-Button-Like "Apply PP4 Moderate*" | Out-Null
    Set-BoxText $variantsBox ""
    # A yield below the table, or a number that is not a percentage, offers nothing.
    Set-BoxText $yieldBox "10"
    if (& $anyApply) { throw "a yield below the table still offered to apply PP4" }
    Set-BoxText $yieldBox "150"
    if (& $anyApply) { throw "a yield above 100% still offered to apply PP4" }
    Click-Button "Close the co-segregation and phenotype helper"
    Find-Button-Like "PP1 strength: Strong*" | Out-Null
    # PP4 lives in the Phenotype tab, not Family and cases where PP1 lives.
    Scroll-To-Button "Phenotype criteria*"
    Click-Button-Like "Phenotype criteria*"
    Find-Button-Like "PP4 strength: Supporting*" | Out-Null

    # The non-segregation helper offers BS4 only where the paper supports it.
    Open-Helper "Family and cases" "Open the non-segregation helper"
    foreach ($label in @("Recessive, compound heterozygous", "Reduced penetrance, unaffected carriers", "Many look-alike cases (phenocopy)", "Conflicting results or a very large family")) {
        Click-Button $label
        if (@(Names | Where-Object { $_ -like "Apply BS4*" }).Count -ne 0) {
            throw "BS4 was offered for a situation where the paper does not support it: $label"
        }
    }
    # The page shares the list's scroll handle; the last situation is below the fold,
    # so bring the first one back into view before choosing it.
    Point-At-List
    for ($i = 0; $i -lt 8; $i++) { Press-Key "{PGUP}" }
    Click-Button "Does not follow the disease"
    Scroll-To-Button "Apply BS4 Strong*"
    $segregation = Capture "05f-bs4"
    Click-Button-Like "Apply BS4 Strong*"
    Click-Button "Close the non-segregation helper"
    Find-Button-Like "BS4 strength: Strong*" | Out-Null

    # The de novo helper: two patients with a highly specific phenotype and confirmed
    # parents earn 2 + 2 = 4 points, Very Strong (ClinGen SVI v1.1, Table 2). A
    # recessive condition with no second variant lowers it one level, to Strong.
    # Every count box has an aria label that names its row; the first row is
    # "highly specific, confirmed".
    $patientsBox = "De novo patients, highly-specific (parents confirmed)"
    Open-Helper "Family and cases" "Open the de novo helper"
    Set-BoxText $patientsBox "2"
    Find-Button-Like "Apply PS2 Very*" | Out-Null
    # The same total can be applied as PM6, which may also reach Very Strong (SVI Table 2).
    Find-Button-Like "Apply PM6 Very*" | Out-Null
    # The page inherits the previous helper's scroll; start at the top.
    Point-At-List
    for ($i = 0; $i -lt 12; $i++) { Press-Key "{PGUP}" }
    Scroll-To-Button "Recessive condition, no second variant found"
    $recessive = (Find-Button "Recessive condition, no second variant found").Current.BoundingRectangle
    $deNovo = Capture "05g-de-novo"
    Click-Point ([int]($recessive.X + 16)) ([int]($recessive.Y + $recessive.Height / 2))
    Find-Button-Like "Apply PS2 Strong*" | Out-Null
    if (@(Names | Where-Object { $_ -like "Apply PS2 Very*" }).Count -ne 0) {
        throw "the recessive rule did not lower the de novo strength"
    }
    Scroll-To-Button "Apply PM6 Strong*"
    Click-Button-Like "Apply PM6 Strong*"
    # Several criteria are applied here, so rows of the 2015 table are met and marked.
    Point-At-Result 600
    for ($i = 0; $i -lt 2; $i++) { Press-Key "{PGDN}" }
    Capture "05g2-table-met-rows" | Out-Null
    for ($i = 0; $i -lt 8; $i++) { Press-Key "{PGUP}" }
    # No patients: nothing to apply.
    Set-BoxText $patientsBox ""
    if (@(Names | Where-Object { $_ -like "Apply PS2*" -or $_ -like "Apply PM6*" }).Count -ne 0) {
        throw "the de novo helper offered a strength with no patients"
    }
    Click-Button "Close the de novo helper"
    Find-Button-Like "PM6 strength: Strong*" | Out-Null
    Scroll-List-To-Top

    # PM3: the source's PAH example gives two points, Strong. Four reaches Very Strong.
    Open-Helper "Family and cases" "Open the PM3 patients helper"
    Set-BoxText "PM3 count: Pathogenic or likely pathogenic, confirmed in trans" "2"
    if (@(Names | Where-Object { $_ -like "Apply PM3*" }).Count -ne 0) {
        throw "PM3 offered evidence before its conditions were confirmed"
    }
    Scroll-To-Button "I checked the PM3 conditions"
    Click-Button "I checked the PM3 conditions"
    Find-Button-Like "Apply PM3 Strong*" | Out-Null
    Set-BoxText "PM3 count: Pathogenic or likely pathogenic, confirmed in trans" "4"
    Scroll-To-Button "Apply PM3 Very*"
    $pm3 = Capture "05h-pm3"
    Click-Button-Like "Apply PM3 Very*"
    Set-BoxText "PM3 count: Pathogenic or likely pathogenic, confirmed in trans" ""
    if (@(Names | Where-Object { $_ -like "Apply PM3*" }).Count -ne 0) {
        throw "PM3 offered evidence without patients"
    }
    Set-BoxText "PM3 count: Homozygous (same variant on both copies)" "20"
    Find-Button-Like "Apply PM3 Moderate*" | Out-Null
    Set-BoxText "PM3 count: Homozygous (same variant on both copies)" ""
    Set-BoxText "PM3 count: Uncertain second variant, confirmed in trans" "20"
    Find-Button-Like "Apply PM3 Supporting*" | Out-Null
    # A negative count must poison an otherwise valid reading, not count as 0:
    # two confirmed patients alone would earn Strong, so Apply must vanish.
    Set-BoxText "PM3 count: Pathogenic or likely pathogenic, confirmed in trans" "2"
    Find-Button-Like "Apply PM3 Strong*" | Out-Null
    Set-BoxText "PM3 count: Uncertain second variant, confirmed in trans" "-1"
    if (@(Names | Where-Object { $_ -like "Apply PM3*" }).Count -ne 0) {
        throw "PM3 accepted a negative count"
    }
    Click-Button "Close the PM3 patients helper"
    Find-Button-Like "PM3 strength: Very*" | Out-Null
    Open-Helper "Population" "Open the BA1 exceptions reference"
    # Plain text is not exposed to automation, so the entries themselves are
    # only a capture (05i); the engine test pins the nine published ids.
    $ba1 = Capture "05i-ba1-exceptions"
    Click-Button "Close the BA1 exceptions reference"
    Scroll-List-To-Top

    # Raising a strength above its default asks for a reason first. BP7 (default
    # Supporting, or Strong from an RNA assay) is one of the few criteria with room above its default.
    # The helper panels above push these rows down, so each click scrolls to its button first.
    # Only the open tab's criteria are drawn: BP7 is under Computational.
    Scroll-To-Button "Computational criteria*"
    Click-Button-Like "Computational criteria*"
    Scroll-To-Button "*BP7:*not applied*"
    Click-Button-Like "*BP7:*not applied*"
    Choose-Strength "BP7" "Strong"
    $raise = Capture "05d-raise-reason"
    Set-BoxText "Reason for raising the strength" "RNA splicing assay shows no effect"
    Scroll-To-Button "Save the reason and raise BP7*"
    Click-Button-Like "Save the reason and raise BP7*"
    Find-Button-Like "BP7 strength: Strong*" | Out-Null
    # Back to the default needs no reason; raising again asks. Escape then leaves the strength unchanged.
    Choose-Strength "BP7" "Supporting"
    Find-Button-Like "BP7 strength: Supporting*" | Out-Null
    Choose-Strength "BP7" "Strong"
    Find-Button-Like "Save the reason and raise BP7*" | Out-Null
    Press-Escape
    Find-Button-Like "BP7 strength: Supporting*" | Out-Null
    if (@(Names | Where-Object { $_ -like "Save the reason and raise*" }).Count -ne 0) {
        throw "Escape did not close the reason prompt"
    }
    # Clicking the criterion code removes it, and its open reason prompt goes with it.
    Choose-Strength "BP7" "Strong"
    Find-Button-Like "Save the reason and raise BP7*" | Out-Null
    Scroll-To-Button "*BP7:*applied*"
    Click-Button-Like "*BP7:*applied*"
    Find-Button-Like "*BP7:*not applied*" | Out-Null
    if (@(Names | Where-Object { $_ -like "Save the reason and raise*" }).Count -ne 0) {
        throw "removing BP7 left its reason prompt open"
    }

    # Clicking a criterion's name opens its page to read; it never applies it. Only the
    # labelled "Apply PM1" button counts evidence. The title is plain text, so this clicks
    # the row beside the code button. PM1 is under Variant type.
    Scroll-To-Button "Variant type criteria*"
    Click-Button-Like "Variant type criteria*"
    Scroll-To-Button "*PM1:*not applied*"
    $pm1Row = (Find-Button-Like "*PM1:*not applied*").Current.BoundingRectangle
    Click-Point ([int]($pm1Row.X + $pm1Row.Width + 60)) ([int]($pm1Row.Y + $pm1Row.Height / 2))
    Find-Button "Back to the criteria from PM1" | Out-Null
    $titleClick = Capture "05j-title-click"
    Click-Button "Back to the criteria from PM1"
    Find-Button-Like "*PM1:*not applied*" | Out-Null

    # "More" opens the criterion's page, with the strength ladder and the rule's own words.
    Scroll-To-Button "More about PM1*"
    Click-Button-Like "More about PM1*"
    Find-Button "Back to the criteria from PM1" | Out-Null
    $ladderTop = Capture "05j2-strength-ladder-top"
    Press-Key "{PGDN}"
    $ladder = Capture "05j2-strength-ladder"
    Click-Button "Back to the criteria from PM1"
    Find-Button-Like "More about PM1*" | Out-Null

    # Two Strong benign criteria on top of the pathogenic evidence meet rows of the
    # 2015 table on both sides. The class is withheld, and the table explains why.
    # These are drawn, not controls, so they are captures for the eye.
    # BS1 and BS2 belong to Population, while the open tab is still Variant type.
    Scroll-To-Button "Population criteria*"
    Click-Button-Like "Population criteria*"
    Scroll-To-Button "*BS1:*not applied*"
    Click-Button-Like "*BS1:*not applied*"
    Scroll-To-Button "*BS2:*not applied*"
    Click-Button-Like "*BS2:*not applied*"
    Point-At-Result 600
    for ($i = 0; $i -lt 10; $i++) { Press-Key "{PGUP}" }
    Capture "05m-withheld-top" | Out-Null
    Press-Key "{PGDN}"
    Press-Key "{PGDN}"
    Capture "05m-withheld-table" | Out-Null
    for ($i = 0; $i -lt 4; $i++) { Press-Key "{PGUP}" }
    Scroll-To-Button "*BS1:*applied*"
    Click-Button-Like "*BS1:*applied*"
    Scroll-To-Button "*BS2:*applied*"
    Click-Button-Like "*BS2:*applied*"
    Find-Button-Like "*BS2:*not applied*" | Out-Null
    Find-Button-Like "*BS1:*not applied*" | Out-Null

    # Page Down and Page Up scroll the list under the mouse pointer.
    # PS1 belongs to Variant type; the open tab is still Population after BS1/BS2.
    # One tab of criteria fits a tall window, so the window is made 600 px tall
    # for this check (the list must overflow to scroll) and put back after it.
    $saved = [System.Windows.Automation.AutomationElement]::FromHandle($h).Current.BoundingRectangle
    [ClassiVarSmokeWin]::SetWindowPos($h, [IntPtr]::Zero, [int]$saved.X, [int]$saved.Y, [int]$saved.Width, 600, 0x0044) | Out-Null
    Start-Sleep -Milliseconds 900
    Scroll-To-Button "Variant type criteria*"
    Click-Button-Like "Variant type criteria*"
    Scroll-To-Button "*PS1:*applied)"
    $ps1 = Find-Button-Like "*PS1:*applied)"
    $r = $ps1.Current.BoundingRectangle
    $before = $r.Y
    [ClassiVarSmokeWin]::SetCursorPos([int]($r.X + $r.Width / 2), [int]($r.Y + $r.Height / 2)) | Out-Null
    Press-Key "{PGDN}"
    $down = (Find-Button-Like "*PS1:*applied)").Current.BoundingRectangle.Y
    if ($down -ge $before) { throw "Page Down did not scroll the criteria list" }
    Press-Key "{PGUP}"
    $up = (Find-Button-Like "*PS1:*applied)").Current.BoundingRectangle.Y
    # A tab has fewer rows than the old full list, so the page steps need not be
    # symmetric (Page Down may hit the bottom early); Page Up must still move back.
    if ($up -le $down) { throw "Page Up did not scroll the criteria list back" }
    [ClassiVarSmokeWin]::SetWindowPos($h, [IntPtr]::Zero, [int]$saved.X, [int]$saved.Y, [int]$saved.Width, [int]$saved.Height, 0x0044) | Out-Null
    Start-Sleep -Milliseconds 900

    # Clearing the gene box and pressing Enter must not offer to wipe the case.
    Click-Button-Like "Step 2: Condition*"
    Set-GeneText ""
    [System.Windows.Forms.SendKeys]::SendWait("{ENTER}")
    Start-Sleep -Milliseconds 500
    $empty = Capture "06-empty-gene"
    if (@(Names | Where-Object { $_ -eq "Yes, continue" }).Count -ne 0) {
        throw "an empty gene box still offers to clear the case"
    }
    # The criteria list is on step 4; the Condition page takes its place on step 2.
    Click-Button-Like "Step 4: Criteria*"
    Start-Sleep -Milliseconds 300
    if (@(Names | Where-Object { $_ -like "*PVS1:*applied*" }).Count -ne 1) {
        throw "the case evidence was lost when the gene box was cleared"
    }

    # The path that once overflowed the stack: a case with an earlier record.
    # The record is entered by hand on step 3, Evidence: it reported VUS with PM2.
    Click-Button-Like "Step 3: Evidence*"
    Click-Button "Add record"
    Find-Button-Like "Record 1*" | Out-Null
    # The record's form sits below the case sections; a control off screen ignores a click.
    Scroll-To-Button "This record reported Uncertain*"
    Click-Button-Like "This record reported Uncertain*"
    Start-Sleep -Milliseconds 300
    $vus = Find-Button-Like "This record reported Uncertain*"
    $state = $null
    try { $state = $vus.GetCurrentPattern([System.Windows.Automation.TogglePattern]::Pattern).Current.ToggleState } catch {}
    if ("$state" -ne "On") { throw "choosing VUS for the new record did not take (toggle state '$state')" }
    # The record's criteria are on step 4; the record stays open there.
    Click-Button-Like "Step 4: Criteria*"
    # Opening a report resets the tab to the first one; PM2 belongs to Population.
    Scroll-To-Button "Population criteria*"
    Click-Button-Like "Population criteria*"
    Scroll-To-Button "*PM2:*not applied*"
    Click-Button-Like "*PM2:*not applied*"
    Find-Button-Like "*PM2:*applied*" | Out-Null
    Click-Button-Like "Record 1*"
    # The name box renames the record as you type.
    Set-BoxText "Lab or source name" "Quest Dx"
    Find-Button-Like "Quest Dx*" | Out-Null
    # Put the criteria list at the top, so the Page Down check below has room to move it.
    # PM2 was on Population; PS1 is in Variant type and stays behind the modal.
    Scroll-To-Button "Variant type criteria*"
    Click-Button-Like "Variant type criteria*"
    $c = (Find-Button-Like "*PS1:*applied)").Current.BoundingRectangle
    [ClassiVarSmokeWin]::SetCursorPos([int]($c.X + $c.Width / 2), [int]($c.Y + $c.Height / 2)) | Out-Null
    Press-Key "{PGUP}"
    Press-Key "{PGUP}"
    Press-Key "{PGUP}"
    # Removing a record must ask first, not delete on one click.
    Click-Button "Remove record"
    Start-Sleep -Milliseconds 300
    if (@(Names | Where-Object { $_ -eq "Yes, continue" }).Count -ne 1) {
        throw "Remove record did not ask for confirmation"
    }
    $modal = Capture "07a-confirm-window"
    # The question owns the keyboard. A helper reads the focused element from
    # UIA; after Tab presses it must stay inside the question (its controls are
    # "Cancel" and "Yes, continue"; the window itself carries no name).
    function Focused-Name {
        $el = [System.Windows.Automation.AutomationElement]::FocusedElement
        if ($null -eq $el) { return "" }
        try { return $el.Current.Name } catch { return "" }
    }
    # The focus container has no accessible name, so UIA reports its named ancestor,
    # the app window itself. That is still inside the question, not behind it.
    $allowed = @("", "ClassiVAR", "Cancel", "Yes, continue")
    for ($i = 0; $i -lt 3; $i++) {
        Press-Key "{TAB}"
        $focused = Focused-Name
        if ($allowed -notcontains $focused) {
            throw "the confirmation window let Tab focus '$focused' behind or outside itself"
        }
    }
    # Page Down must not scroll the list behind the confirmation window. The position
    # is read with the window already open and after the Tab presses, so the only
    # thing that can move it between the two readings is a scroll: opening the
    # question and moving focus inside it are already settled by then.
    $c = (Find-Button-Like "*PS1:*applied)").Current.BoundingRectangle
    $ps1Top = $c.Y
    [ClassiVarSmokeWin]::SetCursorPos([int]($c.X + $c.Width / 2), [int]($c.Y + $c.Height / 2)) | Out-Null
    Press-Key "{PGDN}"
    $ps1Behind = (Find-Button-Like "*PS1:*applied)").Current.BoundingRectangle.Y
    if ($ps1Behind -ne $ps1Top) {
        throw "Page Down scrolled the list behind the confirmation window (PS1 at $ps1Top before, $ps1Behind after)"
    }
    # Escape answers Cancel, and the record is still there.
    Press-Escape
    if (@(Names | Where-Object { $_ -eq "Yes, continue" }).Count -ne 0) {
        throw "Escape did not close the confirmation"
    }
    Find-Button-Like "Quest Dx*" | Out-Null
    Click-Button "Remove record"
    Click-Button "Cancel"
    $reported = Capture "07-reported"

    Click-Button "Compare reports"
    # The history table: the criterion and Today columns are frozen, and the
    # records between them scroll sideways. The table is plain text, so these are
    # captures for the eye rather than assertions. This one is at the wide window.
    Point-At-Result 600
    Press-Key "{PGDN}"
    Press-Key "{PGDN}"
    $historyWide = Capture "07c-history"
    for ($i = 0; $i -lt 4; $i++) { Press-Key "{PGUP}" }

    # The 960 x 600 minimum window: the top bar, the case panel, the criteria
    # and the result must all stay reachable.
    [ClassiVarSmokeWin]::SetWindowPos($h, [IntPtr]::Zero, 60, 60, 960, 600, 0x0044) | Out-Null
    Start-Sleep -Milliseconds 900
    $small = Capture "08-small-window"
    Find-Button-Like "Save case*" | Out-Null
    Scroll-To-Button "Remove record"
    $remove = (Find-Button "Remove record").Current.BoundingRectangle
    $pane = Get-ListArea
    if ($remove.IsEmpty -or $remove.Left -lt $pane.Left -or $remove.Right -gt ($pane.Right - 16)) {
        throw "Remove record is clipped at minimum width: $remove"
    }
    Capture "08-record-controls" | Out-Null
    # Compare reports reset the tab; PM2 is in Population even at the minimum width.
    Scroll-To-Button "Population criteria*"
    Click-Button-Like "Population criteria*"
    Find-Button-Like "*PM2:*applied*" | Out-Null

    Set-Theme "Light"
    $back = Capture "08-light-again"
    if ($back.Background.R -lt 200) { throw "the background did not return to light" }

    # The same table at the narrow window: the frozen pair still leaves room for
    # two record columns. The pane is short here, so this takes more page steps.
    Point-At-Result 520
    for ($i = 0; $i -lt 6; $i++) { Press-Key "{PGDN}" }
    $history = Capture "09-history-narrow"

    # The guided review over the same evidence: switch to it, mark a criterion, move
    # to the next step with Next, and switch back to the free list.
    # The header's "Back to my assessment" stays in view; the report chips scroll away.
    Click-Button "Back to my assessment"
    Click-Button "Guided review: one step at a time"
    Find-Button-Like "Question 1, Population*" | Out-Null
    Scroll-To-Button "Review BA1*"
    Click-Button-Like "Review BA1*"
    Find-Button-Like "Apply BA1*" | Out-Null
    Capture "10a-review-rule" | Out-Null
    Click-Button "Back to the criteria from BA1"
    Scroll-To-Button "Mark BA1 as does not apply"
    Click-Button "Mark BA1 as does not apply"
    Find-Button-Like "Clear the review of BA1*" | Out-Null
    Capture "10-guided-population" | Out-Null
    Click-Button-Like "Next*Variant type"
    Scroll-To-Button "Mark PVS1 as deferred"
    Find-Button-Like "Mark PVS1 as deferred" | Out-Null
    Capture "10b-guided-variant-type" | Out-Null
    # The optional context card: answer one question, see the answer chosen, clear it.
    Scroll-To-Button "Answer optional variant context questions"
    Click-Button "Answer optional variant context questions"
    $missense = "*predicted consequence*: Missense"
    Scroll-To-Button $missense
    Click-Button-Like $missense
    Capture "10c-guided-context" | Out-Null
    # The hints are plain text, which automation cannot read, so the capture is for
    # the eye. The chosen answer is checked through its pressed state.
    function Answer-State {
        $toggle = [System.Windows.Automation.TogglePattern]::Pattern
        return "$((Find-Button-Like $missense).GetCurrentPattern($toggle).Current.ToggleState)"
    }
    if ((Answer-State) -ne "On") { throw "the chosen context answer is not marked as chosen" }
    Click-Button-Like $missense
    if ((Answer-State) -ne "Off") { throw "a second click did not clear the context answer" }
    Scroll-To-Button "Hide optional variant context questions"
    Click-Button "Hide optional variant context questions"
    Click-Button "Free review: every criterion by kind"
    Scroll-To-Button "Population criteria*"
    Click-Button-Like "Population criteria*"
    Find-Button-Like "*PM2:*applied*" | Out-Null

    Write-Host "GUI smoke passed. Screenshots:" -ForegroundColor Green
    $shots | ForEach-Object { Write-Host "  $_" }
}
finally {
    $proc.CloseMainWindow() | Out-Null
    Start-Sleep -Milliseconds 500
    if (-not $proc.HasExited) { $proc.Kill() }
    # Leave the curator's theme exactly as it was before the smoke test.
    if ($hadSettings) { Set-Content -Path $settings -Value $originalSettings -NoNewline }
    elseif (Test-Path $settings) { Remove-Item $settings -Force }
}
