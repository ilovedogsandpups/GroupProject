using System.Text;
using System.Text.Json;
using AdminPortal.Models;

namespace AdminPortal.Services;

public class LoyaltyApiClient
{
    private readonly HttpClient _http;
    private static readonly JsonSerializerOptions JsonOpts = new()
    {
        PropertyNameCaseInsensitive = true,
        PropertyNamingPolicy = null
    };

    public LoyaltyApiClient(HttpClient http)
    {
        _http = http;
    }

    public async Task<List<MemberDto>> GetAllMembersAsync(CancellationToken ct = default)
    {
        using var response = await _http.GetAsync("/api/ManageMember/GetAllMember", ct);
        var body = await response.Content.ReadAsStringAsync(ct);

        if (!response.IsSuccessStatusCode)
        {
            throw new InvalidOperationException(
                $"Could not load members (HTTP {(int)response.StatusCode}): {TrimError(body)}");
        }

        return ParseList<MemberDto>(body);
    }

    public async Task<MemberDto?> FindMemberByIdAsync(int id, CancellationToken ct = default)
    {
        using var response = await _http.GetAsync($"/api/ManageMember/FindMemberById?id={id}", ct);
        var body = await response.Content.ReadAsStringAsync(ct);

        if (!response.IsSuccessStatusCode || string.IsNullOrWhiteSpace(body))
        {
            return null;
        }

        return JsonSerializer.Deserialize<MemberDto>(body, JsonOpts);
    }

    public async Task<(bool Ok, string Message)> CreateMemberAsync(NewMemberRequest payload, CancellationToken ct = default)
    {
        var json = JsonSerializer.Serialize(payload, JsonOpts);
        using var content = new StringContent(json, Encoding.UTF8, "application/json");
        using var response = await _http.PostAsync("/api/ManageMember/CreateMember", content, ct);
        var body = await response.Content.ReadAsStringAsync(ct);

        if (!response.IsSuccessStatusCode)
        {
            return (false, $"Failed to create member (HTTP {(int)response.StatusCode}): {TrimError(body)}");
        }

        return (true, $"Member \"{payload.Name}\" added.");
    }

    public async Task<(bool Ok, string Message)> EditMemberAsync(MemberParamRequest payload, CancellationToken ct = default)
    {
        var json = JsonSerializer.Serialize(payload, JsonOpts);
        using var content = new StringContent(json, Encoding.UTF8, "application/json");
        using var response = await _http.PostAsync("/api/ManageMember/EditMember", content, ct);
        var body = await response.Content.ReadAsStringAsync(ct);

        if (!response.IsSuccessStatusCode)
        {
            return (false, $"Failed to update member (HTTP {(int)response.StatusCode}): {TrimError(body)}");
        }

        return (true, $"Member \"{payload.Name}\" updated.");
    }

    private static List<T> ParseList<T>(string rawBody)
    {
        var trimmed = rawBody.Trim();
        if (string.IsNullOrEmpty(trimmed)) return new List<T>();

        if (trimmed.StartsWith('['))
        {
            return JsonSerializer.Deserialize<List<T>>(trimmed, JsonOpts) ?? new List<T>();
        }

        if (trimmed.StartsWith('{'))
        {
            using var doc = JsonDocument.Parse(trimmed);
            foreach (var prop in doc.RootElement.EnumerateObject())
            {
                if (prop.Value.ValueKind == JsonValueKind.Array &&
                    new[] { "data", "result", "items", "list", "value" }
                        .Contains(prop.Name, StringComparer.OrdinalIgnoreCase))
                {
                    return JsonSerializer.Deserialize<List<T>>(prop.Value.GetRawText(), JsonOpts) ?? new List<T>();
                }
            }
        }

        return new List<T>();
    }

    private static string TrimError(string body)
    {
        if (string.IsNullOrWhiteSpace(body)) return "No error details returned.";
        var clean = body.Trim();
        return clean.Length > 180 ? clean[..180] + "..." : clean;
    }
}