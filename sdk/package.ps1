# SPDX-License-Identifier: Apache-2.0
#Requires -Version 7.0
$ErrorActionPreference = 'Stop'
Push-Location (Split-Path $PSScriptRoot -Parent)
try {
    $dir = New-Item -ItemType Directory -Force out
    dotnet build sdk/USPI.Bfs -c Release -o out/Bfs
    if ($LASTEXITCODE) { throw 'Reference engine build failed' }
    node sdk/test.mjs ./out/Bfs/USPI.Bfs.exe
    if ($LASTEXITCODE) { throw 'SDK tests failed' }
    $files = @(
        'README.md','README.en.md','LICENSE','spec/USPI-1.0.md','spec/USPI-1.0.zh-CN.md','spec/uspi.schema.json',
        'sdk/README.md','sdk/README.en.md','sdk/LICENSE','sdk/client.mjs','sdk/example.mjs','sdk/test.mjs','sdk/package.ps1',
        'sdk/USPI.Bfs/Program.cs','sdk/USPI.Bfs/USPI.Bfs.csproj',
        'Bfs/USPI.Bfs.exe','Bfs/USPI.Bfs.dll','Bfs/USPI.Bfs.deps.json','Bfs/USPI.Bfs.runtimeconfig.json'
    )
    $archive = Join-Path $dir.FullName 'USPI-1.0-Developer-Kit.zip'
    $stream = [IO.File]::Open($archive, [IO.FileMode]::Create)
    try {
        $zip = [IO.Compression.ZipArchive]::new($stream,[IO.Compression.ZipArchiveMode]::Create)
        try {
            foreach ($file in $files) {
                $folder = if ($file.StartsWith('Bfs/')) { $dir.FullName } else { $PWD.Path }
                [IO.Compression.ZipFileExtensions]::CreateEntryFromFile($zip,(Join-Path $folder $file),$file) | Out-Null
            }
        } finally { $zip.Dispose() }
    } finally { $stream.Dispose() }
    "$((Get-FileHash $archive).Hash.ToLowerInvariant())  USPI-1.0-Developer-Kit.zip" |
        Set-Content out/SHA256SUMS -Encoding ascii
} finally { Pop-Location }
