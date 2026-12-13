# Resolves amzn.to short links to ASINs. Writes data\asins.json. Run via resolve-asins.bat
$ErrorActionPreference = 'Stop'
[Net.ServicePointManager]::SecurityProtocol = [Net.SecurityProtocolType]::Tls12
$root = Split-Path -Parent $PSScriptRoot
$products = Get-Content (Join-Path $root 'data\products.json') -Raw -Encoding UTF8 | ConvertFrom-Json

function Find-Asin([string]$u) {
    if ($u -match '/(?:dp|gp/product|gp/aw/d)/([A-Z0-9]{10})') { return $Matches[1] }
    return $null
}

function Resolve-Short([string]$start) {
    $url = $start; $tag = $null
    for ($i = 0; $i -lt 6; $i++) {
        $req = [Net.HttpWebRequest]::Create($url)
        $req.AllowAutoRedirect = $false
        $req.Method = 'GET'
        $req.Timeout = 20000
        $req.UserAgent = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120 Safari/537.36'
        try { $resp = $req.GetResponse() } catch [Net.WebException] { $resp = $_.Exception.Response; if (-not $resp) { throw } }
        $loc = $resp.Headers['Location']
        $resp.Close()
        if (-not $loc) { break }
        $next = ([Uri]::new([Uri]$url, $loc)).AbsoluteUri
        if ($next -match '[?&]tag=([^&]+)') { $tag = $Matches[1] }
        $asin = Find-Asin $next
        if ($asin) { return @{ asin = $asin; tag = $tag; url = $next } }
        $url = $next
    }
    return @{ asin = $null; tag = $tag; url = $url }
}

$out = [ordered]@{}
$ok = 0; $fail = 0
foreach ($p in $products) {
    try {
        $r = Resolve-Short $p.affiliateUrl
        if ($r.asin) { $ok++; Write-Host ("{0,3}  {1}  {2}" -f $p.id, $r.asin, $p.name) }
        else { $fail++; Write-Host ("{0,3}  NOT FOUND  {1}" -f $p.id, $p.name) -ForegroundColor Yellow }
        $out["$($p.id)"] = [ordered]@{ asin = $r.asin; tag = $r.tag }
    } catch {
        $fail++
        Write-Host ("{0,3}  ERROR  {1}: {2}" -f $p.id, $p.name, $_.Exception.Message) -ForegroundColor Red
        $out["$($p.id)"] = [ordered]@{ asin = $null; tag = $null }
    }
    Start-Sleep -Milliseconds 400
}
$json = $out | ConvertTo-Json -Depth 4
[IO.File]::WriteAllText((Join-Path $root 'data\asins.json'), $json, (New-Object Text.UTF8Encoding($false)))
Write-Host ""
Write-Host "Done. Found: $ok, failed: $fail. File: data\asins.json" -ForegroundColor Green
