namespace routes.Server.DTOs
{
    public class OptimizeRouteRequest
    {
        public List<PdvDto> Pdvs { get; set; } = [];
        public PdvDto? StartMarker { get; set; }
        public int? StartIndex { get; set; }
    }
}
