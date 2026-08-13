using System.Text.Json;
using System.Text.Json.Serialization;
using Microsoft.Extensions.Caching.Memory;
using Microsoft.Extensions.Options;
using routes.Server.DTOs;

namespace routes.Server.Services
{
    public class OsrmService
    {
        private static readonly JsonSerializerOptions JsonOptions = new(JsonSerializerDefaults.Web);
        private const int MaxOsrmCoordinatePathLength = 1500;

        private readonly HttpClient _httpClient;
        private readonly IMemoryCache _cache;
        private readonly MemoryCacheEntryOptions _cacheEntryOptions;
        private readonly RouteOptimizationCriterion _optimizationCriterion;

        // Inicializa el cliente OSRM y la caché; se registra desde `routes.Server/Program.cs` con `AddHttpClient<OsrmService>()`.
        public OsrmService(HttpClient httpClient, IMemoryCache cache, IOptions<OsrmOptions> options)
        {
            _httpClient = httpClient;
            _cache = cache;

            var resolvedOptions = options.Value;
            _optimizationCriterion = resolvedOptions.OptimizationCriterion;
            _cacheEntryOptions = new MemoryCacheEntryOptions
            {
                SlidingExpiration = TimeSpan.FromMinutes(Math.Max(1, resolvedOptions.CacheMinutes)),
                Size = 1
            };
            var baseUrl = resolvedOptions.BaseUrl.TrimEnd('/') + "/";

            if (_httpClient.BaseAddress == null)
            {
                _httpClient.BaseAddress = new Uri(baseUrl);
            }

            _httpClient.Timeout = TimeSpan.FromSeconds(Math.Max(5, resolvedOptions.TimeoutSeconds));
        }

        // Optimiza el orden de los PDV y calcula distancia/duración; lo llama `routes.Server/Controllers/RoutesController.cs`.
        public async Task<OptimizedRouteResponse> OptimizeRouteAsync(IReadOnlyList<PdvDto> pdvs, PdvDto? startMarker = null, int? startIndex = null, CancellationToken cancellationToken = default)
        {
            if (pdvs.Count == 0)
            {
                return new OptimizedRouteResponse { Success = true };
            }

            if (pdvs.Count == 1)
            {
                var onlyPoint = pdvs[0];
                return new OptimizedRouteResponse
                {
                    Success = true,
                    OrderedPdvs = [onlyPoint],
                    Path = [new RouteGeometryPointDto { Latitude = onlyPoint.Latitude, Longitude = onlyPoint.Longitude }],
                    Legs = []
                };
            }

            var coordinates = pdvs.Select(pdv => new Coordinate(pdv.Latitude, pdv.Longitude)).ToArray();

            try
            {
                var matrix = await GetMatrixAsync(coordinates, cancellationToken);
                var orderedIndices = BuildNearestNeighborOrder(matrix, coordinates, ResolveStartIndex(pdvs, startMarker, startIndex));
                var orderedPdvs = orderedIndices.Select(index => pdvs[index]).ToList();
                var legs = BuildRouteLegs(matrix, pdvs, orderedIndices);
                var totals = CalculateTotals(matrix, orderedIndices);
                var route = await TryGetRouteAsync(orderedPdvs, cancellationToken);
                var hasRouteGeometry = route?.Path is { Count: > 0 };

                return new OptimizedRouteResponse
                {
                    Success = true,
                    OrderedPdvs = orderedPdvs,
                    Path = hasRouteGeometry ? route!.Path : orderedPdvs.Select(pdv => new RouteGeometryPointDto
                    {
                        Latitude = pdv.Latitude,
                        Longitude = pdv.Longitude
                    }).ToList(),
                    Legs = legs,
                    TotalDistanceMeters = route?.DistanceMeters ?? totals.DistanceMeters,
                    TotalDurationSeconds = route?.DurationSeconds ?? totals.DurationSeconds
                };
            }
            catch (Exception ex)
            {
                return new OptimizedRouteResponse
                {
                    Success = false,
                    Error = $"OSRM no pudo optimizar la ruta: {ex.Message}"
                };
            }
        }

        // Resuelve el punto de inicio con `startIndex`, `startMarker` o un índice aleatorio; usado por `OptimizeRouteAsync`.
        private static int ResolveStartIndex(IReadOnlyList<PdvDto> pdvs, PdvDto? startMarker, int? startIndex)
        {
            if (startIndex is >= 0 && startIndex < pdvs.Count)
            {
                return startIndex.Value;
            }

            if (startMarker == null)
            {
                return Random.Shared.Next(pdvs.Count);
            }

            var index = pdvs.ToList().FindIndex(pdv =>
                string.Equals(pdv.Pdv, startMarker.Pdv, StringComparison.OrdinalIgnoreCase)
                && pdv.Latitude.Equals(startMarker.Latitude)
                && pdv.Longitude.Equals(startMarker.Longitude));

            return index >= 0 ? index : Random.Shared.Next(pdvs.Count);
        }

        // Obtiene la matriz OSRM con cache y fallback estimado; usado internamente por `OptimizeRouteAsync`.
        private async Task<OsrmMatrix> GetMatrixAsync(IReadOnlyList<Coordinate> coordinates, CancellationToken cancellationToken)
        {
            var coordinatePath = BuildCoordinatePath(coordinates);

            if (IsCoordinatePathTooLong(coordinatePath))
            {
                return BuildFallbackMatrix(coordinates);
            }

            var cacheKey = $"osrm-table:{coordinatePath}:distance-duration";

            if (_cache.TryGetValue<OsrmMatrix>(cacheKey, out var cachedMatrix) && cachedMatrix != null)
            {
                return cachedMatrix;
            }

            try
            {
                var response = await _httpClient.GetAsync($"table/v1/driving/{coordinatePath}?annotations=distance,duration", cancellationToken);
                response.EnsureSuccessStatusCode();

                var payload = await response.Content.ReadAsStringAsync(cancellationToken);
                var matrix = JsonSerializer.Deserialize<OsrmTableResponse>(payload, JsonOptions)
                    ?? throw new InvalidOperationException("OSRM table response was empty.");

                if (matrix.Distances == null || matrix.Durations == null)
                {
                    throw new InvalidOperationException("OSRM table response did not contain distance or duration data.");
                }

                var result = new OsrmMatrix(matrix.Distances, matrix.Durations)
                {
                    Coordinates = coordinates
                };

                _cache.Set(cacheKey, result, _cacheEntryOptions);

                return result;
            }
            catch (Exception ex) when (ShouldFallbackToEstimatedMatrix(ex))
            {
                return BuildFallbackMatrix(coordinates);
            }
        }

        // Intenta traer la geometría completa de la ruta; usado internamente por `OptimizeRouteAsync`.
        private async Task<OsrmRouteResult?> TryGetRouteAsync(IReadOnlyList<PdvDto> orderedPdvs, CancellationToken cancellationToken)
        {
            try
            {
                var coordinatePath = BuildCoordinatePath(orderedPdvs.Select(pdv => new Coordinate(pdv.Latitude, pdv.Longitude)));

                if (IsCoordinatePathTooLong(coordinatePath))
                {
                    return null;
                }

                var cacheKey = $"osrm-route:{coordinatePath}:full-geojson";

                if (_cache.TryGetValue<OsrmRouteResult>(cacheKey, out var cachedRoute) && cachedRoute != null)
                {
                    return cachedRoute;
                }

                var response = await _httpClient.GetAsync($"route/v1/driving/{coordinatePath}?overview=full&geometries=geojson&steps=false", cancellationToken);
                response.EnsureSuccessStatusCode();

                var payload = await response.Content.ReadAsStringAsync(cancellationToken);
                var routeResponse = JsonSerializer.Deserialize<OsrmRouteResponse>(payload, JsonOptions)
                    ?? throw new InvalidOperationException("OSRM route response was empty.");

                var firstRoute = routeResponse.Routes?.FirstOrDefault()
                    ?? throw new InvalidOperationException("OSRM route response did not contain a route.");

                var result = new OsrmRouteResult(
                    firstRoute.Distance,
                    firstRoute.Duration,
                    firstRoute.Geometry?.Coordinates?.Select(point => new RouteGeometryPointDto
                    {
                        Longitude = point[0],
                        Latitude = point[1]
                    }).ToList() ?? []);

                _cache.Set(cacheKey, result, _cacheEntryOptions);

                return result;
            }
            catch
            {
                return null;
            }
        }

        // Construye el orden de visita con heurística de vecino más cercano; usado por `OptimizeRouteAsync`.
        private List<int> BuildNearestNeighborOrder(OsrmMatrix matrix, IReadOnlyList<Coordinate> coordinates, int startIndex)
        {
            var remaining = new HashSet<int>(Enumerable.Range(0, coordinates.Count));
            var ordered = new List<int>(coordinates.Count);
            var currentIndex = startIndex;

            ordered.Add(currentIndex);
            remaining.Remove(currentIndex);

            while (remaining.Count > 0)
            {
                var nextIndex = remaining
                    .OrderBy(candidate => GetLegScore(matrix, currentIndex, candidate, coordinates, _optimizationCriterion))
                    .First();

                ordered.Add(nextIndex);
                remaining.Remove(nextIndex);
                currentIndex = nextIndex;
            }

            return ordered;
        }

        // Calcula el costo entre dos puntos según el criterio elegido; usado por `BuildNearestNeighborOrder`.
        private double GetLegScore(OsrmMatrix matrix, int fromIndex, int toIndex, IReadOnlyList<Coordinate> coordinates, RouteOptimizationCriterion criterion)
        {
            var primary = criterion == RouteOptimizationCriterion.Distance
                ? matrix.Distances[fromIndex][toIndex]
                : matrix.Durations[fromIndex][toIndex];

            if (primary.HasValue)
            {
                return primary.Value;
            }

            var fallback = criterion == RouteOptimizationCriterion.Distance
                ? matrix.Durations[fromIndex][toIndex]
                : matrix.Distances[fromIndex][toIndex];

            if (fallback.HasValue)
            {
                return fallback.Value;
            }

            return HaversineDistanceMeters(coordinates[fromIndex], coordinates[toIndex]);
        }

        // Suma distancia y duración de la ruta ordenada; usado por `OptimizeRouteAsync`.
        private (double DistanceMeters, double DurationSeconds) CalculateTotals(OsrmMatrix matrix, IReadOnlyList<int> orderedIndices)
        {
            double distanceMeters = 0;
            double durationSeconds = 0;

            for (var i = 0; i < orderedIndices.Count - 1; i++)
            {
                var fromIndex = orderedIndices[i];
                var toIndex = orderedIndices[i + 1];
                var distance = matrix.Distances[fromIndex][toIndex] ?? HaversineDistanceMeters(matrix.Coordinates[fromIndex], matrix.Coordinates[toIndex]);

                distanceMeters += distance;
                durationSeconds += matrix.Durations[fromIndex][toIndex] ?? EstimateDurationSeconds(distance);
            }

            return (distanceMeters, durationSeconds);
        }

        // Detalla cada tramo entre PDV consecutivos con distancia y duración; se exporta al Excel del frontend.
        private List<RouteLegDto> BuildRouteLegs(OsrmMatrix matrix, IReadOnlyList<PdvDto> pdvs, IReadOnlyList<int> orderedIndices)
        {
            var legs = new List<RouteLegDto>(Math.Max(0, orderedIndices.Count - 1));

            for (var i = 0; i < orderedIndices.Count - 1; i++)
            {
                var fromIndex = orderedIndices[i];
                var toIndex = orderedIndices[i + 1];
                var distanceMeters = matrix.Distances[fromIndex][toIndex]
                    ?? HaversineDistanceMeters(matrix.Coordinates[fromIndex], matrix.Coordinates[toIndex]);

                legs.Add(new RouteLegDto
                {
                    FromOrder = i + 1,
                    ToOrder = i + 2,
                    FromPdv = pdvs[fromIndex],
                    ToPdv = pdvs[toIndex],
                    DistanceMeters = distanceMeters,
                    DurationSeconds = matrix.Durations[fromIndex][toIndex] ?? EstimateDurationSeconds(distanceMeters)
                });
            }

            return legs;
        }

        // Calcula distancia en línea recta entre dos coordenadas; usado como fallback interno.
        private static double HaversineDistanceMeters(Coordinate start, Coordinate end)
        {
            const double earthRadiusMeters = 6_371_000;

            var dLat = DegreesToRadians(end.Latitude - start.Latitude);
            var dLon = DegreesToRadians(end.Longitude - start.Longitude);
            var lat1 = DegreesToRadians(start.Latitude);
            var lat2 = DegreesToRadians(end.Latitude);

            var a = Math.Sin(dLat / 2) * Math.Sin(dLat / 2)
                + Math.Cos(lat1) * Math.Cos(lat2)
                * Math.Sin(dLon / 2) * Math.Sin(dLon / 2);

            var c = 2 * Math.Atan2(Math.Sqrt(a), Math.Sqrt(1 - a));
            return earthRadiusMeters * c;
        }

        // Convierte grados a radianes; usado por `HaversineDistanceMeters`.
        private static double DegreesToRadians(double degrees) => degrees * (Math.PI / 180.0);

        // Arma el tramo de coordenadas para la URL OSRM; usado por las llamadas HTTP de la clase.
        private static string BuildCoordinatePath(IEnumerable<Coordinate> coordinates)
        {
            return string.Join(';', coordinates.Select(c => c.ToOsrmToken()));
        }

        // Detecta si la URL de coordenadas supera el límite permitido por OSRM; usado internamente.
        private static bool IsCoordinatePathTooLong(string coordinatePath)
        {
            return coordinatePath.Length > MaxOsrmCoordinatePathLength;
        }

        // Decide si un error de OSRM debe caer a matriz estimada; usado por `GetMatrixAsync`.
        private static bool ShouldFallbackToEstimatedMatrix(Exception exception)
        {
            if (exception is UriFormatException)
            {
                return true;
            }

            if (exception is InvalidOperationException invalidOperationException)
            {
                return invalidOperationException.Message.Contains("URI", StringComparison.OrdinalIgnoreCase)
                    || invalidOperationException.Message.Contains("too long", StringComparison.OrdinalIgnoreCase);
            }

            return false;
        }

        // Construye una matriz estimada cuando OSRM no responde o la URL es demasiado larga; usado por `GetMatrixAsync`.
        private static OsrmMatrix BuildFallbackMatrix(IReadOnlyList<Coordinate> coordinates)
        {
            var distances = new List<List<double?>>(coordinates.Count);
            var durations = new List<List<double?>>(coordinates.Count);

            for (var fromIndex = 0; fromIndex < coordinates.Count; fromIndex++)
            {
                var distanceRow = new List<double?>(coordinates.Count);
                var durationRow = new List<double?>(coordinates.Count);

                for (var toIndex = 0; toIndex < coordinates.Count; toIndex++)
                {
                    if (fromIndex == toIndex)
                    {
                        distanceRow.Add(0);
                        durationRow.Add(0);
                        continue;
                    }

                    var distanceMeters = HaversineDistanceMeters(coordinates[fromIndex], coordinates[toIndex]);
                    distanceRow.Add(distanceMeters);
                    durationRow.Add(EstimateDurationSeconds(distanceMeters));
                }

                distances.Add(distanceRow);
                durations.Add(durationRow);
            }

            return new OsrmMatrix(distances, durations)
            {
                Coordinates = coordinates
            };
        }

        // Estima duración a partir de distancia con una velocidad promedio fija; usado en el fallback.
        private static double EstimateDurationSeconds(double distanceMeters)
        {
            const double averageSpeedMetersPerSecond = 11.11111111111111;
            return distanceMeters / averageSpeedMetersPerSecond;
        }

        private sealed record Coordinate(double Latitude, double Longitude)
        {
            // Devuelve el formato `lon,lat` que espera OSRM; usado por `BuildCoordinatePath`.
            public string ToOsrmToken() => $"{Longitude.ToString(System.Globalization.CultureInfo.InvariantCulture)},{Latitude.ToString(System.Globalization.CultureInfo.InvariantCulture)}";
        }

        private sealed record OsrmMatrix(List<List<double?>> Distances, List<List<double?>> Durations)
        {
            public IReadOnlyList<Coordinate> Coordinates { get; init; } = [];
        }

        private sealed record OsrmRouteResult(double? DistanceMeters, double? DurationSeconds, List<RouteGeometryPointDto> Path);

        private sealed class OsrmTableResponse
        {
            [JsonPropertyName("distances")]
            public List<List<double?>>? Distances { get; set; }

            [JsonPropertyName("durations")]
            public List<List<double?>>? Durations { get; set; }
        }

        private sealed class OsrmRouteResponse
        {
            [JsonPropertyName("routes")]
            public List<OsrmRoute>? Routes { get; set; }
        }

        private sealed class OsrmRoute
        {
            [JsonPropertyName("distance")]
            public double? Distance { get; set; }

            [JsonPropertyName("duration")]
            public double? Duration { get; set; }

            [JsonPropertyName("geometry")]
            public OsrmGeometry? Geometry { get; set; }
        }

        private sealed class OsrmGeometry
        {
            [JsonPropertyName("coordinates")]
            public List<double[]>? Coordinates { get; set; }
        }
    }
}
