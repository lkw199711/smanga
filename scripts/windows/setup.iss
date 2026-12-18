[Setup]
AppId=Smanga.Desktop
AppName=Smanga
AppVersion={#AppVersion}
AppPublisher=Smanga
DefaultDirName={localappdata}\Programs\Smanga
UsePreviousAppDir=yes
DisableDirPage=auto
DisableProgramGroupPage=yes
UninstallDisplayIcon={app}\smanga-electron.exe
PrivilegesRequired=lowest
ArchitecturesAllowed=x64compatible
CloseApplications=yes
RestartApplications=no
OutputDir={#OutputDir}
OutputBaseFilename=Smanga-Setup-{#AppVersion}-x64
Compression=lzma2
SolidCompression=yes
WizardStyle=modern

[Files]
Source: "{#PackageDir}\*"; DestDir: "{app}"; Excludes: "\data,\data\*,\.env"; Flags: ignoreversion recursesubdirs createallsubdirs
Source: "{#PackageDir}\data\*"; DestDir: "{app}\data"; Flags: onlyifdoesntexist uninsneveruninstall recursesubdirs createallsubdirs
Source: "{#PackageDir}\.env"; DestDir: "{app}"; Flags: onlyifdoesntexist uninsneveruninstall

[Icons]
Name: "{userprograms}\Smanga"; Filename: "{app}\smanga-electron.exe"; WorkingDir: "{app}"

[Run]
Filename: "{app}\smanga-electron.exe"; WorkingDir: "{app}"; Description: "Launch Smanga"; Flags: nowait postinstall skipifsilent
