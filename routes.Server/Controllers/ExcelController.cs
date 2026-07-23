using Microsoft.AspNetCore.Mvc;
using routes.Server.DTOs;
using routes.Server.Services;

namespace routes.Server.Controllers
{
    [ApiController]
    [Route("api/[controller]")]
    public class ExcelController : ControllerBase
    {
        private readonly ExcelService _excelService;

        public ExcelController(ExcelService excelService)
        {
            _excelService = excelService;
        }

        [HttpPost("upload")]
        public IActionResult Upload(IFormFile file)
        {
            if (file == null || file.Length == 0)
            {
                return BadRequest(new ExcelUploadResponse
                {
                    Success = false,
                    Error = "No file was provided or the file is empty."
                });
            }

            var result = _excelService.ProcessFile(file);

            if (!result.Success)
            {
                return BadRequest(result);
            }

            return Ok(result);
        }
    }
}
