namespace routes.Server.DTOs
{
    public class ExcelUploadResponse
    {
        public bool Success { get; set; }
        public int TotalRecords { get; set; }
        public int ValidRecords { get; set; }
        public int InvalidRecords { get; set; }
        public List<PdvDto> Data { get; set; } = [];
        public string? Error { get; set; }
    }
}
