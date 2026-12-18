# بيسجّل مهمة في ويندوز تحدّث أسعار الحاسبة كل يوم الساعة 7 الصبح (ولو الجهاز كان مقفول، أول ما يفتح).
# التشغيل مرة واحدة:  powershell -ExecutionPolicy Bypass -File .\schedule-daily.ps1
# الإلغاء:            Unregister-ScheduledTask -TaskName 'Ibtkar Qty Prices' -Confirm:$false
$dir = Split-Path -Parent $MyInvocation.MyCommand.Path
$node = (Get-Command node -ErrorAction SilentlyContinue).Source
if (-not $node) { Write-Host 'محتاج Node.js 18 او احدث: https://nodejs.org'; exit 1 }
# بيشتغل من خلال cmd ويكتب كل اللي حصل في update-log.txt
$action = New-ScheduledTaskAction -Execute 'cmd.exe' -Argument "/c `"`"$node`" `"$dir\update-prices.mjs`" >> `"$dir\update-log.txt`" 2>&1`"" -WorkingDirectory $dir
$trigger = New-ScheduledTaskTrigger -Daily -At 7:00am
$settings = New-ScheduledTaskSettingsSet -StartWhenAvailable -AllowStartIfOnBatteries -DontStopIfGoingOnBatteries -ExecutionTimeLimit (New-TimeSpan -Minutes 15)
Register-ScheduledTask -TaskName 'Ibtkar Qty Prices' -Action $action -Trigger $trigger -Settings $settings -Description 'تحديث أسعار حاسبات الكميات من مواقع الموردين' -Force | Out-Null
Write-Host 'تمام: الأسعار هتتحدّث كل يوم الساعة 7 الصبح.'
