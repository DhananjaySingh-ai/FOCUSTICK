$ErrorActionPreference = "Stop"
Set-Location $PSScriptRoot
npm run build --workspace=packages/core
npm run build --workspace=apps/server
npm run build --workspace=apps/desktop
Set-Location "$PSScriptRoot\apps\desktop"
npx electron .
