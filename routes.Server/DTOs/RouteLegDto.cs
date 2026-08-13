namespace routes.Server.DTOs
{
    public class RouteLegDto
    {
        public int FromOrder { get; set; }
        public int ToOrder { get; set; }
        public PdvDto? FromPdv { get; set; }
        public PdvDto? ToPdv { get; set; }
        public double DistanceMeters { get; set; }
        public double DurationSeconds { get; set; }
    }
}
