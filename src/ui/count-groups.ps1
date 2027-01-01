# Saves the name and number of users of each group your policies use. It never saves who they are.
$ids = 'GROUP-IDS'

$ErrorActionPreference = 'Stop'
$graph = 'https://graph.microsoft.com/v1.0/groups'
Connect-MgGraph -Scopes GroupMember.Read.All -NoWelcome

$groups = foreach ($id in $ids) {
    try {
        $group = Invoke-MgGraphRequest -Method GET -Uri ($graph + "/$id" + '?$select=id,displayName,visibility')
        $users = $null
        # Hidden members can be left out without an error, so those groups aren't counted.
        if ($group.visibility -ne 'HiddenMembership') {
            # Counts people in nested groups too, the way Conditional Access does.
            $page = Invoke-MgGraphRequest -Method GET -Headers @{ ConsistencyLevel = 'eventual' } -Uri ($graph + "/$id" + '/transitiveMembers/microsoft.graph.user?$count=true&$top=1&$select=id')
            $users = $page['@odata.count']
        }
        [pscustomobject]@{ id = $group.id; displayName = $group.displayName; userCount = $users }
    }
    catch {
        Write-Warning "Left out group $id. $_"
    }
}

ConvertTo-Json -InputObject @{ value = @($groups) } -Depth 3 | Set-Content -Path groups.json -Encoding UTF8
Write-Output "Groups saved to groups.json: $(@($groups).Count)"
