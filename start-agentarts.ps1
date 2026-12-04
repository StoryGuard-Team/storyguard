$ErrorActionPreference = 'Stop'
Set-Location -LiteralPath $PSScriptRoot

$env:MODEL_PROVIDER = 'agentarts'
$env:AGENTARTS_API_URL = 'https://defaultgw-hbrdgzbzhe.cn-southwest-2.huaweicloud-agentarts.com/runtimes/agent-arts-c141c53fdd9c43ffa3cce49988ccac8d/invocations'
$credentialFile = Join-Path $HOME 'Downloads\credentials (1).csv'

function Set-SecretEnvironmentVariable([string]$Name, [string]$Prompt) {
    $secureValue = Read-Host $Prompt -AsSecureString
    $pointer = [Runtime.InteropServices.Marshal]::SecureStringToBSTR($secureValue)
    try {
        [Environment]::SetEnvironmentVariable($Name, [Runtime.InteropServices.Marshal]::PtrToStringBSTR($pointer), 'Process')
    }
    finally {
        [Runtime.InteropServices.Marshal]::ZeroFreeBSTR($pointer)
        $secureValue.Dispose()
    }
}

try {
    if ((-not $env:HUAWEICLOUD_SDK_AK -or -not $env:HUAWEICLOUD_SDK_SK) -and (Test-Path -LiteralPath $credentialFile)) {
        $credentials = @(Import-Csv -LiteralPath $credentialFile -Encoding UTF8)
        if ($credentials.Count -ne 1) { throw 'Expected one credential row in the CSV file.' }
        $env:HUAWEICLOUD_SDK_AK = $credentials[0].'Access Key Id'
        $env:HUAWEICLOUD_SDK_SK = $credentials[0].'Secret Access Key'
        $credentials = $null
    }
    if (-not $env:HUAWEICLOUD_SDK_AK) {
        Set-SecretEnvironmentVariable 'HUAWEICLOUD_SDK_AK' 'Enter Huawei IAM access key ID (AK)'
    }
    if (-not $env:HUAWEICLOUD_SDK_SK) {
        Set-SecretEnvironmentVariable 'HUAWEICLOUD_SDK_SK' 'Enter Huawei IAM secret access key (SK)'
    }
    if (-not $env:HUAWEICLOUD_SDK_AK -or -not $env:HUAWEICLOUD_SDK_SK) {
        throw 'AK/SK cannot be empty.'
    }
    npm start
}
finally {
    Remove-Item Env:\HUAWEICLOUD_SDK_AK, Env:\HUAWEICLOUD_SDK_SK -ErrorAction SilentlyContinue
}
