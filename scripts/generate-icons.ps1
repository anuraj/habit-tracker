Add-Type -AssemblyName System.Drawing
foreach ($size in @(180, 192, 512)) {
    $bitmap = [System.Drawing.Bitmap]::new($size, $size)
    $graphics = [System.Drawing.Graphics]::FromImage($bitmap)
    $graphics.SmoothingMode = [System.Drawing.Drawing2D.SmoothingMode]::AntiAlias
    $graphics.Clear([System.Drawing.ColorTranslator]::FromHtml('#245c45'))
    $pen = [System.Drawing.Pen]::new([System.Drawing.ColorTranslator]::FromHtml('#e6f1b7'), $size * 0.086)
    $pen.StartCap = [System.Drawing.Drawing2D.LineCap]::Round
    $pen.EndCap = [System.Drawing.Drawing2D.LineCap]::Round
    $pen.LineJoin = [System.Drawing.Drawing2D.LineJoin]::Round
    $points = [System.Drawing.PointF[]]@(
        [System.Drawing.PointF]::new($size * 0.303, $size * 0.521),
        [System.Drawing.PointF]::new($size * 0.434, $size * 0.652),
        [System.Drawing.PointF]::new($size * 0.705, $size * 0.346)
    )
    $graphics.DrawLines($pen, $points)
    $brush = [System.Drawing.SolidBrush]::new($pen.Color)
    $graphics.FillEllipse($brush, $size * 0.656, $size * 0.650, $size * 0.086, $size * 0.086)
    $name = if ($size -eq 180) { 'apple-touch-icon.png' } else { "icon-$size.png" }
    $bitmap.Save((Join-Path $PSScriptRoot "..\public\$name"), [System.Drawing.Imaging.ImageFormat]::Png)
    $brush.Dispose()
    $pen.Dispose()
    $graphics.Dispose()
    $bitmap.Dispose()
}
