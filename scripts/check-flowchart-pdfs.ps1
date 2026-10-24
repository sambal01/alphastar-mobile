param([string]$WorkspaceRoot = 'C:\capstone\alphastar-mobile')
$ErrorActionPreference = 'Stop'
Add-Type -AssemblyName System.Runtime.WindowsRuntime
$null = [Windows.Storage.StorageFile, Windows.Storage, ContentType=WindowsRuntime]
$null = [Windows.Data.Pdf.PdfDocument, Windows.Data.Pdf, ContentType=WindowsRuntime]
$null = [Windows.Storage.Streams.InMemoryRandomAccessStream, Windows.Storage.Streams, ContentType=WindowsRuntime]
$null = [Windows.Storage.Streams.DataReader, Windows.Storage.Streams, ContentType=WindowsRuntime]
$pdfValueAdapter = [System.WindowsRuntimeSystemExtensions].GetMethods() | Where-Object { $_.Name -eq 'AsTask' -and $_.IsGenericMethodDefinition -and $_.GetGenericArguments().Count -eq 1 -and $_.GetParameters().Count -eq 1 -and $_.GetParameters()[0].ParameterType.Name -eq 'IAsyncOperation`1' } | Select-Object -First 1
$pdfActionAdapter = [System.WindowsRuntimeSystemExtensions].GetMethods() | Where-Object { $_.Name -eq 'AsTask' -and -not $_.IsGenericMethod -and $_.GetParameters().Count -eq 1 -and $_.GetParameters()[0].ParameterType.Name -eq 'IAsyncAction' } | Select-Object -First 1
function Wait-PdfValue($Operation, [Type]$ResultType) {
  $pdfValueTask = $pdfValueAdapter.MakeGenericMethod($ResultType).Invoke($null, @($Operation))
  $pdfValueTask.Wait()
  return $pdfValueTask.Result
}
function Wait-PdfAction($Operation) {
  $pdfActionTask = $pdfActionAdapter.Invoke($null, @($Operation))
  $pdfActionTask.Wait()
}
$pdfQaRoot = Join-Path $WorkspaceRoot 'tmp\pdfs\flowchart-pdf-qa'
$null = New-Item -ItemType Directory -Path $pdfQaRoot -Force
foreach ($pdfPlatform in @('website', 'mobile', 'desktop')) {
  $pdfFilePath = Join-Path $WorkspaceRoot ('output\pdf\alphastar-' + $pdfPlatform + '-flowcharts.pdf')
  $pdfStorageFile = Wait-PdfValue ([Windows.Storage.StorageFile]::GetFileFromPathAsync($pdfFilePath)) ([Windows.Storage.StorageFile])
  $pdfDocument = Wait-PdfValue ([Windows.Data.Pdf.PdfDocument]::LoadFromFileAsync($pdfStorageFile)) ([Windows.Data.Pdf.PdfDocument])
  foreach ($pdfPageIndex in @(0, ($pdfDocument.PageCount - 1)) | Select-Object -Unique) {
    $pdfPage = $pdfDocument.GetPage([uint32]$pdfPageIndex)
    $pdfStream = [Windows.Storage.Streams.InMemoryRandomAccessStream]::new()
    $pdfOptions = [Windows.Data.Pdf.PdfPageRenderOptions, Windows.Data.Pdf, ContentType=WindowsRuntime]::new()
    $pdfOptions.DestinationWidth = 1200
    Wait-PdfAction ($pdfPage.RenderToStreamAsync($pdfStream, $pdfOptions))
    $pdfReader = [Windows.Storage.Streams.DataReader]::new($pdfStream.GetInputStreamAt(0))
    $null = Wait-PdfValue ($pdfReader.LoadAsync([uint32]$pdfStream.Size)) ([uint32])
    $pdfBytes = New-Object byte[] ([int]$pdfStream.Size)
    $pdfReader.ReadBytes($pdfBytes)
    $pdfPreviewPath = Join-Path $pdfQaRoot ($pdfPlatform + '-page-' + ($pdfPageIndex + 1) + '.png')
    [System.IO.File]::WriteAllBytes($pdfPreviewPath, $pdfBytes)
    $pdfReader.Dispose()
    $pdfStream.Dispose()
    $pdfPage.Dispose()
    [pscustomobject]@{ Platform = $pdfPlatform; Page = ($pdfPageIndex + 1); TotalPages = $pdfDocument.PageCount; Preview = $pdfPreviewPath }
  }
}
