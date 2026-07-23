namespace routes.Server.Services
{
    public class OsrmOptions
    {
        public const string SectionName = "Osrm";

        public string BaseUrl { get; set; } = "https://router.project-osrm.org/";
        public int TimeoutSeconds { get; set; } = 30;
        public int CacheMinutes { get; set; } = 30;
        public RouteOptimizationCriterion OptimizationCriterion { get; set; } = RouteOptimizationCriterion.Duration;
    }
}
