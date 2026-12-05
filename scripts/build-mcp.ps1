# Собирает MCP-сервер Доски (ADR 0019) и печатает готовые строки подключения для ИИ-клиентов.
$ErrorActionPreference = 'Stop'
[Console]::OutputEncoding = [System.Text.Encoding]::UTF8
$root = Split-Path -Parent $PSScriptRoot
Set-Location $root

pnpm build:mcp
if ($LASTEXITCODE -ne 0) { exit $LASTEXITCODE }

$server = (Join-Path $root 'dist-mcp\doska-mcp.mjs').Replace('\', '/')
$skills = (Join-Path $root 'skills').Replace('\', '/')
$json = @{ mcpServers = @{ doska = @{ command = 'node'; args = @($server) } } } | ConvertTo-Json -Depth 5

Write-Host ''
Write-Host "Сервер: $server" -ForegroundColor Green
Write-Host ''
Write-Host 'Claude Code:' -ForegroundColor Cyan
Write-Host "  claude mcp add --scope user doska -- node `"$server`""
Write-Host "  скилы: скопируйте папки из $skills в ~/.claude/skills/"
Write-Host ''
Write-Host 'Claude Desktop (claude_desktop_config.json) и Cursor (~/.cursor/mcp.json):' -ForegroundColor Cyan
Write-Host $json
Write-Host ''
Write-Host 'Codex (~/.codex/config.toml):' -ForegroundColor Cyan
Write-Host '  [mcp_servers.doska]'
Write-Host '  command = "node"'
Write-Host "  args = [`"$server`"]"
Write-Host ''
Write-Host 'Подробности и параметры --projects, --device — docs/mcp.md'
