namespace routes.Server.DTOs
{
    public class OptimizedRouteResponse
    {
        public bool Success { get; set; }
        public List<PdvDto> OrderedPdvs { get; set; } = [];
        public List<RouteGeometryPointDto> Path { get; set; } = [];
        public List<RouteLegDto> Legs { get; set; } = [];
        public double TotalDistanceMeters { get; set; }
        public double TotalDurationSeconds { get; set; }
        public string? Error { get; set; }
    }
}
