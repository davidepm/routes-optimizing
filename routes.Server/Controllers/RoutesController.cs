using Microsoft.AspNetCore.Mvc;
using routes.Server.DTOs;
using routes.Server.Services;

namespace routes.Server.Controllers
{
    [ApiController]
    [Route("api/[controller]")]
    public class RoutesController : ControllerBase
    {
        private readonly OsrmService _osrmService;

        public RoutesController(OsrmService osrmService)
        {
            _osrmService = osrmService;
        }

        [HttpPost("optimize")]
        public async Task<IActionResult> Optimize([FromBody] OptimizeRouteRequest request, CancellationToken cancellationToken)
        {
            if (request.Pdvs == null || request.Pdvs.Count == 0)
            {
                return BadRequest(new OptimizedRouteResponse
                {
                    Success = false,
                    Error = "Se requiere al menos un PDV para optimizar la ruta."
                });
            }

            var result = await _osrmService.OptimizeRouteAsync(request.Pdvs, request.StartMarker, request.StartIndex, cancellationToken);

            if (!result.Success)
            {
                return StatusCode(StatusCodes.Status502BadGateway, result);
            }

            return Ok(result);
        }
    }
}
