using System.Text.Json;
using AdminPortal.Models;
using Microsoft.Extensions.Options;

namespace AdminPortal.Services;

public class JwtTokenService
{
    private readonly HttpClient _http;
    private readonly LoyaltyApiOptions _options;
    private readonly SemaphoreSlim _lock = new(1, 1);
    private string? _cachedToken;

    public JwtTokenService(HttpClient http, IOptions<LoyaltyApiOptions> options)
    {
        _http = http;
        _options = options.Value;
    }

    public bool HasCredentials =>
        !string.IsNullOrWhiteSpace(_options.JwtUserName) &&
        !string.IsNullOrWhiteSpace(_options.JwtPassword);

    public async Task<string> GetTokenAsync(bool forceRefresh = false, CancellationToken ct = default)
    {
        if (!forceRefresh && !string.IsNullOrWhiteSpace(_cachedToken))
        {
            return _cachedToken;
        }

        await _lock.WaitAsync(ct);
        try
        {
            if (!forceRefresh && !string.IsNullOrWhiteSpace(_cachedToken))
            {
                return _cachedToken;
            }

            if (!HasCredentials)
            {
                throw new InvalidOperationException(
                    "JWT credentials are missing. Add JwtUserName and JwtPassword to AdminPortal/appsettings.Local.json.");
            }

            var url =
                $"/api/JWTToken/Post?UserName={Uri.EscapeDataString(_options.JwtUserName)}" +
                $"&Password={Uri.EscapeDataString(_options.JwtPassword)}";

            using var request = new HttpRequestMessage(HttpMethod.Post, url);
            using var response = await _http.SendAsync(request, ct);
            var body = await response.Content.ReadAsStringAsync(ct);

            if (!response.IsSuccessStatusCode)
            {
                throw new InvalidOperationException(
                    $"Failed to obtain JWT token (HTTP {(int)response.StatusCode}). Check your credentials in appsettings.Local.json.");
            }

            var token = ExtractToken(body);
            if (string.IsNullOrWhiteSpace(token))
            {
                throw new InvalidOperationException(
                    "JWT endpoint succeeded, but the response did not contain a readable token.");
            }

            _cachedToken = token;
            return _cachedToken;
        }
        finally
        {
            _lock.Release();
        }
    }

    public void ClearToken() => _cachedToken = null;

    private static string? ExtractToken(string rawBody)
    {
        var trimmed = rawBody.Trim();
        if (string.IsNullOrEmpty(trimmed)) return null;

        // Case 1: JSON string token e.g. "eyJhbGci..."
        if (trimmed.StartsWith('"') && trimmed.EndsWith('"'))
        {
            try { return JsonSerializer.Deserialize<string>(trimmed)?.Trim(); }
            catch { return trimmed.Trim('"'); }
        }

        // Case 2: JSON object e.g. { "token": "eyJ..." }
        if (trimmed.StartsWith('{'))
        {
            try
            {
                using var doc = JsonDocument.Parse(trimmed);
                var candidates = new[] { "token", "accessToken", "access_token", "jwt", "jwtToken", "data" };
                foreach (var prop in doc.RootElement.EnumerateObject())
                {
                    if (candidates.Contains(prop.Name, StringComparer.OrdinalIgnoreCase) &&
                        prop.Value.ValueKind == JsonValueKind.String)
                    {
                        return prop.Value.GetString()?.Trim();
                    }
                }
            }
            catch
            {
                return null;
            }
        }

        // Case 3: Plain-text JWT
        return trimmed;
    }
}