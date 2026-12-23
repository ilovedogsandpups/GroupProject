using System.Text;
using System.Text.Json;
using System.Text.Json.Serialization;
using AdminPortal.Models;

namespace AdminPortal.Services;

public class LoyaltyApiClient
{
    private readonly HttpClient _http;
    private static readonly JsonSerializerOptions JsonOpts = new()
    {
        PropertyNameCaseInsensitive = true,
        PropertyNamingPolicy = null,
        NumberHandling = JsonNumberHandling.AllowReadingFromString
    };

    public LoyaltyApiClient(HttpClient http)
    {
        _http = http;
    }

    // ---------- A1: Members ----------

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

        return ParseSingle<MemberDto>(body);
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

    var cleanBody = body.Trim().Trim('"');
    if (cleanBody.Contains("already exist", StringComparison.OrdinalIgnoreCase) ||
        cleanBody.Contains("duplicate", StringComparison.OrdinalIgnoreCase) ||
        cleanBody.Contains("fail", StringComparison.OrdinalIgnoreCase) ||
        cleanBody.Contains("invalid", StringComparison.OrdinalIgnoreCase) ||
        cleanBody.Contains("error", StringComparison.OrdinalIgnoreCase))
    {
        return (false, cleanBody);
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

    // ---------- A2: Point Records ----------

    public async Task<List<PointRecordDto>> GetAllPointAssignRecordsAsync(CancellationToken ct = default)
    {
        using var response = await _http.PostAsync("/api/ManagePoint/GetAllPointAssignRecord", content: null, ct);
        var body = await response.Content.ReadAsStringAsync(ct);

        if (!response.IsSuccessStatusCode)
        {
            throw new InvalidOperationException(
                $"Could not load point records (HTTP {(int)response.StatusCode}): {TrimError(body)}");
        }

        return ParseList<PointRecordDto>(body);
    }

    // ---------- A3: Vouchers ----------

    public async Task<List<RewardDto>> GetAllVouchersAsync(CancellationToken ct = default)
    {
        
        using var response = await _http.GetAsync("/api/MemberVoucher/GetAllVoucher", ct);
        
        var body = await response.Content.ReadAsStringAsync(ct);

        if (!response.IsSuccessStatusCode)
        {
            throw new InvalidOperationException(
                $"Could not load vouchers (HTTP {(int)response.StatusCode}): {TrimError(body)}");
        }

        return ParseList<RewardDto>(body);
    }

    public async Task<RewardDto?> GetVoucherByIdAsync(int id, CancellationToken ct = default)
    {
        using var response = await _http.PostAsync($"/api/ManageRewards/GetVoucher?id={id}", content: null, ct);
        var body = await response.Content.ReadAsStringAsync(ct);

        if (!response.IsSuccessStatusCode || string.IsNullOrWhiteSpace(body))
        {
            return null;
        }

        return ParseSingle<RewardDto>(body);
    }

    public async Task<(bool Ok, string Message)> CreateVoucherAsync(
        CreateRewardRequest payload,
        string? discountAmount,
        CancellationToken ct = default)
    {
        var existingIds = new HashSet<int>();
        if (!string.IsNullOrWhiteSpace(discountAmount))
        {
            try
            {
                var before = await GetAllVouchersAsync(ct);
                existingIds = before.Select(v => v.Id).ToHashSet();
            }
            catch
            {
                // Non-fatal; we can still inspect the CreateVoucher response body.
            }
        }

        var json = JsonSerializer.Serialize(payload, JsonOpts);
        using var content = new StringContent(json, Encoding.UTF8, "application/json");
        using var response = await _http.PostAsync("/api/ManageRewards/CreateVoucher", content, ct);
        var body = await response.Content.ReadAsStringAsync(ct);

        if (!response.IsSuccessStatusCode)
        {
            return (false, $"Failed to create voucher (HTTP {(int)response.StatusCode}): {TrimError(body)}");
        }

        if (string.IsNullOrWhiteSpace(discountAmount))
        {
            return (true, $"Voucher \"{payload.Name}\" added.");
        }

        // Swagger quirk: CreateVoucher (createReward) omits DiscountAmount, so follow up with EditVoucher.
        var created = ParseSingle<RewardDto>(body);
        if (created is null || created.Id <= 0)
        {
            try
            {
                var after = await GetAllVouchersAsync(ct);
                created = after
                    .Where(v => !existingIds.Contains(v.Id) &&
                                string.Equals(v.Name?.Trim(), payload.Name?.Trim(), StringComparison.OrdinalIgnoreCase))
                    .OrderByDescending(v => v.Id)
                    .FirstOrDefault();
            }
            catch
            {
                created = null;
            }
        }

        if (created is null || created.Id <= 0)
        {
            return (true, $"Voucher \"{payload.Name}\" added. Open Edit to confirm the discount amount.");
        }

        created.DiscountAmount = discountAmount.Trim();
        if (string.IsNullOrWhiteSpace(created.Type))
        {
            created.Type = "Voucher";
        }

        var (editOk, _) = await EditVoucherAsync(created, ct);
        return editOk
            ? (true, $"Voucher \"{payload.Name}\" added with discount {created.DiscountAmount}.")
            : (true, $"Voucher \"{payload.Name}\" added, but the discount could not be saved automatically. Click Edit to set it.");
    }

    public async Task<(bool Ok, string Message)> EditVoucherAsync(RewardDto payload, CancellationToken ct = default)
    {
        var json = JsonSerializer.Serialize(payload, JsonOpts);
        using var content = new StringContent(json, Encoding.UTF8, "application/json");
        using var response = await _http.PostAsync("/api/ManageRewards/EditVoucher", content, ct);
        var body = await response.Content.ReadAsStringAsync(ct);

        Console.WriteLine($"[EDIT VOUCHER DEBUG] Sending: {json}");
        Console.WriteLine($"[EDIT VOUCHER DEBUG] HTTP {(int)response.StatusCode}: {body}");
        

        if (!response.IsSuccessStatusCode)
        {
            return (false, $"Failed to update voucher (HTTP {(int)response.StatusCode}): {TrimError(body)}");
        }
        

        return (true, $"Voucher \"{payload.Name}\" updated.");
    }

    // ---------- A4*: Rewards ----------

    public async Task<List<RewardDto>> GetAllRewardsAsync(CancellationToken ct = default)
    {
        using var response = await _http.GetAsync("/api/ManageRewards/GetAllRewards", ct);
        var body = await response.Content.ReadAsStringAsync(ct);

        if (!response.IsSuccessStatusCode)
        {
            throw new InvalidOperationException(
                $"Could not load rewards (HTTP {(int)response.StatusCode}): {TrimError(body)}");
        }

        return ParseList<RewardDto>(body);
    }

    public async Task<RewardDto?> GetRewardByIdAsync(int id, CancellationToken ct = default)
    {
        using var response = await _http.PostAsync($"/api/ManageRewards/GetReward?id={id}", content: null, ct);
        var body = await response.Content.ReadAsStringAsync(ct);

        if (!response.IsSuccessStatusCode || string.IsNullOrWhiteSpace(body))
        {
            return null;
        }

        return ParseSingle<RewardDto>(body);
    }

    public async Task<(bool Ok, string Message)> CreateRewardAsync(CreateRewardRequest payload, CancellationToken ct = default)
    {
        var json = JsonSerializer.Serialize(payload, JsonOpts);
        using var content = new StringContent(json, Encoding.UTF8, "application/json");
        using var response = await _http.PostAsync("/api/ManageRewards/CreateReward", content, ct);
        var body = await response.Content.ReadAsStringAsync(ct);

        if (!response.IsSuccessStatusCode)
        {
            return (false, $"Failed to create reward (HTTP {(int)response.StatusCode}): {TrimError(body)}");
        }

        return (true, $"Reward \"{payload.Name}\" added.");
    }

    public async Task<(bool Ok, string Message)> EditRewardAsync(RewardDto payload, CancellationToken ct = default)
    {
        var json = JsonSerializer.Serialize(payload, JsonOpts);
        using var content = new StringContent(json, Encoding.UTF8, "application/json");
        using var response = await _http.PostAsync("/api/ManageRewards/EditReward", content, ct);
        var body = await response.Content.ReadAsStringAsync(ct);

        if (!response.IsSuccessStatusCode)
        {
            return (false, $"Failed to update reward (HTTP {(int)response.StatusCode}): {TrimError(body)}");
        }
        Console.WriteLine($"[UPDATE DEBUG] Sending: {json}");
Console.WriteLine($"[UPDATE DEBUG] HTTP {(int)response.StatusCode}: {body}");

        return (true, $"Reward \"{payload.Name}\" updated.");
    }

    public async Task<(bool Ok, string Message)> DeleteRewardAsync(int id, string? name, CancellationToken ct = default)
    {
        using var response = await _http.PostAsync($"/api/ManageRewards/DeleteReward?id={id}", content: null, ct);
        var body = await response.Content.ReadAsStringAsync(ct);

        if (!response.IsSuccessStatusCode)
        {
            return (false, $"Failed to delete reward (HTTP {(int)response.StatusCode}): {TrimError(body)}");
        }

        var label = string.IsNullOrWhiteSpace(name) ? $"Reward #{id}" : $"\"{name}\"";
        return (true, $"Reward {label} deleted.");
    }

    // ---------- JSON Helpers ----------

    // ---------- Admin Auth ----------

    public async Task<(bool Ok, AdminUserDto? User, string Message)> VerifyAdminUserAsync(
        string username,
        string password,
        CancellationToken ct = default)
    {
        var url =
            $"/api/JWTToken/GetUser?username={Uri.EscapeDataString(username.Trim())}" +
            $"&password={Uri.EscapeDataString(password)}";

        using var response = await _http.GetAsync(url, ct);
        var body = await response.Content.ReadAsStringAsync(ct);

        if (response.StatusCode == System.Net.HttpStatusCode.Unauthorized ||
            response.StatusCode == System.Net.HttpStatusCode.NotFound)
        {
            return (false, null, "Invalid admin username or password.");
        }

        if (!response.IsSuccessStatusCode)
        {
            return (false, null, $"Login failed (HTTP {(int)response.StatusCode}): {TrimError(body)}");
        }

        var user = ParseSingle<AdminUserDto>(body);
        if (user is null || string.IsNullOrWhiteSpace(user.UserName))
        {
            return (false, null, "Invalid admin username or password.");
        }

        if (!string.Equals(user.UserName.Trim(), username.Trim(), StringComparison.OrdinalIgnoreCase))
        {
            return (false, null, "Invalid admin username or password.");
        }

        if (!string.IsNullOrEmpty(user.Password) &&
            !string.Equals(user.Password, password, StringComparison.Ordinal))
        {
            return (false, null, "Invalid admin username or password.");
        }

        return (true, user, "Signed in.");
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

    private static T? ParseSingle<T>(string rawBody) where T : class
    {
        var trimmed = rawBody.Trim();
        if (!trimmed.StartsWith('{')) return null;

        try
        {
            using var doc = JsonDocument.Parse(trimmed);
            foreach (var prop in doc.RootElement.EnumerateObject())
            {
                if (prop.Value.ValueKind == JsonValueKind.Object &&
                    new[] { "data", "result", "item", "value" }
                        .Contains(prop.Name, StringComparer.OrdinalIgnoreCase))
                {
                    return JsonSerializer.Deserialize<T>(prop.Value.GetRawText(), JsonOpts);
                }
            }

            return JsonSerializer.Deserialize<T>(trimmed, JsonOpts);
        }
        catch
        {
            return null;
        }
    }

    private static string TrimError(string body)
{
    if (string.IsNullOrWhiteSpace(body)) return "No error details returned.";
    var clean = body.Trim();

    if (clean.StartsWith('{'))
    {
        try
        {
            using var doc = JsonDocument.Parse(clean);
            if (doc.RootElement.TryGetProperty("errors", out var errors) &&
                errors.ValueKind == JsonValueKind.Object)
            {
                var parts = new List<string>();
                foreach (var prop in errors.EnumerateObject())
                {
                    var msgs = prop.Value.ValueKind == JsonValueKind.Array
                        ? string.Join(", ", prop.Value.EnumerateArray().Select(x => x.GetString()))
                        : prop.Value.GetRawText();
                    parts.Add($"{prop.Name}: {msgs}");
                }
                if (parts.Count > 0) return string.Join(" | ", parts);
            }
        }
        catch { }
    }

    return clean.Length > 300 ? clean[..300] + "..." : clean;
}
}