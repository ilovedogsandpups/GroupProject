using System.Text.Json;

namespace AdminPortal.Services;

public class JwtTokenService
{
    private readonly HttpClient _http;

    public JwtTokenService(HttpClient http)
    {
        _http = http;
    }

    public bool HasCredentials => true;

    public async Task<(bool Ok, string? Token, string Message)> RequestTokenAsync(
        string username,
        string password,
        CancellationToken ct = default)
    {
        var url =
            $"/api/JWTToken/Post?UserName={Uri.EscapeDataString(username.Trim())}" +
            $"&Password={Uri.EscapeDataString(password)}";

        using var request = new HttpRequestMessage(HttpMethod.Post, url);
        using var response = await _http.SendAsync(request, ct);
        var body = await response.Content.ReadAsStringAsync(ct);

        if (!response.IsSuccessStatusCode)
        {
            return (false, null, "Invalid username or password.");
        }

        var token = ExtractToken(body);
        if (string.IsNullOrWhiteSpace(token))
        {
            return (false, null, "Login succeeded, but no JWT token was returned.");
        }

        return (true, token, "Signed in.");
    }

    private static string? ExtractToken(string rawBody)
    {
        var trimmed = rawBody.Trim();
        if (string.IsNullOrEmpty(trimmed)) return null;

        if (trimmed.StartsWith('"') && trimmed.EndsWith('"'))
        {
            try { return JsonSerializer.Deserialize<string>(trimmed)?.Trim(); }
            catch { return trimmed.Trim('"'); }
        }

        if (trimmed.StartsWith('{'))
        {
            try
            {
                using var doc = JsonDocument.Parse(trimmed);
                var candidates = new[] { "SuccessToken", "token", "accessToken", "access_token", "jwt", "jwtToken", "data" };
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

        return trimmed;
    }
}