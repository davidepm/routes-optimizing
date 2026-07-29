using OfficeOpenXml;
using routes.Server.DTOs;

namespace routes.Server.Services
{
    public class ExcelService
    {
        private static readonly string[] SupportedExtensions = [".xls", ".xlsx"];

        private static readonly string[] RequiredColumns = ["pdv", "latitud", "longitud"];

        // Lee y valida el Excel de PDV; lo llama `routes.Server/Controllers/ExcelController.cs`.
        public ExcelUploadResponse ProcessFile(IFormFile file)
        {
            var response = new ExcelUploadResponse();

            var extension = Path.GetExtension(file.FileName).ToLowerInvariant();
            if (!SupportedExtensions.Contains(extension))
            {
                response.Error = $"Unsupported file extension '{extension}'. Supported formats: .xls, .xlsx";
                return response;
            }

            ExcelPackage.License.SetNonCommercialOrganization("Route Optimization");

            using var stream = new MemoryStream();
            file.CopyTo(stream);
            stream.Position = 0;

            using var package = new ExcelPackage(stream);
            var worksheet = package.Workbook.Worksheets[0];
            if (worksheet == null)
            {
                response.Error = "The file does not contain any worksheets.";
                return response;
            }

            var columnMap = BuildColumnMap(worksheet);
            if (columnMap == null)
            {
                response.Error = $"Required columns not found: {string.Join(", ", RequiredColumns)}. Ensure the file has headers: PDV, Latitud, Longitud.";
                return response;
            }

            var pdvs = new List<PdvDto>();
            var totalRows = 0;
            var validRows = 0;
            var invalidRows = 0;

            for (var row = 2; row <= worksheet.Dimension.End.Row; row++)
            {
                var pdvValue = worksheet.Cells[row, columnMap.PdvColumn].Text?.Trim();
                var latValue = worksheet.Cells[row, columnMap.LatColumn].Text?.Trim();
                var lonValue = worksheet.Cells[row, columnMap.LonColumn].Text?.Trim();

                if (string.IsNullOrWhiteSpace(pdvValue) && string.IsNullOrWhiteSpace(latValue) && string.IsNullOrWhiteSpace(lonValue))
                {
                    continue;
                }

                totalRows++;

                if (string.IsNullOrWhiteSpace(pdvValue))
                {
                    invalidRows++;
                    continue;
                }

                if (!double.TryParse(latValue, System.Globalization.NumberStyles.Float, System.Globalization.CultureInfo.InvariantCulture, out var latitude))
                {
                    invalidRows++;
                    continue;
                }

                if (!double.TryParse(lonValue, System.Globalization.NumberStyles.Float, System.Globalization.CultureInfo.InvariantCulture, out var longitude))
                {
                    invalidRows++;
                    continue;
                }

                validRows++;
                pdvs.Add(new PdvDto
                {
                    Pdv = pdvValue,
                    Latitude = latitude,
                    Longitude = longitude
                });
            }

            response.Success = true;
            response.TotalRecords = totalRows;
            response.ValidRecords = validRows;
            response.InvalidRecords = invalidRows;
            response.Data = pdvs;

            return response;
        }

        // Ubica las columnas requeridas por encabezado; usado internamente por `ProcessFile`.
        private static ColumnMapping? BuildColumnMap(OfficeOpenXml.ExcelWorksheet worksheet)
        {
            var headerRow = 1;
            var columns = new Dictionary<string, int>(StringComparer.OrdinalIgnoreCase);

            for (var col = 1; col <= worksheet.Dimension.End.Column; col++)
            {
                var header = worksheet.Cells[headerRow, col].Text?.Trim();
                if (!string.IsNullOrWhiteSpace(header))
                {
                    columns[header] = col;
                }
            }

            if (!RequiredColumns.All(c => columns.ContainsKey(c)))
            {
                return null;
            }

            return new ColumnMapping
            {
                PdvColumn = columns["pdv"],
                LatColumn = columns["latitud"],
                LonColumn = columns["longitud"]
            };
        }

        private sealed class ColumnMapping
        {
            public int PdvColumn { get; set; }
            public int LatColumn { get; set; }
            public int LonColumn { get; set; }
        }
    }
}
