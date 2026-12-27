' Runs the launcher with no window of its own. Waits on it only to put the failure in front
' of the user: with nothing on screen, a launch that dies has no other way to say so.
dim shell, code
set shell = CreateObject("WScript.Shell")
code = shell.Run("""" & WScript.Arguments(0) & """ run", 0, True)
if code <> 0 then
  MsgBox "Book Reader could not start. See " & shell.ExpandEnvironmentStrings("%LOCALAPPDATA%") & "\BookReader\launch.log", 16, "Book Reader"
end if
