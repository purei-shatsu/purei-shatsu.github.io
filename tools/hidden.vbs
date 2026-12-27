' Runs the launcher with no window of its own. Waits on it only to put the failure in front
' of the user: with nothing on screen, a launch that dies has no other way to say so, and the
' last line of its log is the one that says why.
'
' The log is named here, one per launch, because a second book opened while the first is still
' running must not meet a file the first one is holding - that failed the launch before it
' could run, let alone explain itself. A launch that worked leaves nothing behind.
dim shell, fso, dir, log, code, stream, text, reason
set shell = CreateObject("WScript.Shell")
set fso = CreateObject("Scripting.FileSystemObject")

dir = shell.ExpandEnvironmentStrings("%LOCALAPPDATA%") & "\BookReader"
if not fso.FolderExists(dir) then fso.CreateFolder(dir)
log = dir & "\launch-" & Int(Timer * 100) & ".log"

code = shell.Run("""" & WScript.Arguments(0) & """ """ & log & """", 0, True)
if code = 0 then
  if fso.FileExists(log) then fso.DeleteFile(log)
  WScript.Quit
end if

reason = ""
if fso.FileExists(log) then
  set stream = fso.OpenTextFile(log, 1)
  do until stream.AtEndOfStream
    text = Trim(stream.ReadLine())
    if text <> "" then reason = text
  loop
  stream.Close
end if

MsgBox "Book Reader could not start." & vbCrLf & vbCrLf & reason & vbCrLf & vbCrLf & log, 16, "Book Reader"
