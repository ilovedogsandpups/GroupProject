using System.Globalization;
using System.Text;
using System.Text.Json;
using System.Text.Json.Serialization;
using UserWeb.Models;

namespace UserWeb.Services;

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

    // ---------- W1: Customer Login ----------

    public async Task<(bool Ok, MemberDto? Member, string Message)> CheckEmailPasswordAsync(
        string email,
        string password,
        CancellationToken ct = default)
    {
        var payload = new EmailLoginRequest { Email = email.Trim(), Password = password };
        var json = JsonSerializer.Serialize(payload, JsonOpts);
        using var content = new StringContent(json, Encoding.UTF8, "application/json");
        using var response = await _http.PostAsync("/api/MemberLogin/CheckEmailPassword", content, ct);
        var body = await response.Content.ReadAsStringAsync(ct);

        if (!response.IsSuccessStatusCode)
        {
            return (false, null, response.StatusCode == System.Net.HttpStatusCode.Unauthorized
                ? "Invalid email or password."
                : $"Login failed (HTTP {(int)response.StatusCode}): {TrimError(body)}");
        }

        var trimmed = body.Trim();
        if (string.IsNullOrEmpty(trimmed) ||
            trimmed.Equals("false", StringComparison.OrdinalIgnoreCase) ||
            trimmed.Equals("null", StringComparison.OrdinalIgnoreCase))
        {
            return (false, null, "Invalid email or password.");
        }

        // Check quoted string responses like "Invalid password" or "Success"
        if (trimmed.StartsWith('"') && trimmed.EndsWith('"'))
        {
            string unquoted;
            try { unquoted = JsonSerializer.Deserialize<string>(trimmed) ?? ""; }
            catch { unquoted = trimmed.Trim('"'); }

            if (LooksLikeFailure(unquoted))
            {
                return (false, null, string.IsNullOrWhiteSpace(unquoted) ? "Invalid email or password." : unquoted);
            }
        }
        else if (trimmed.StartsWith('{'))
        {
            using var doc = JsonDocument.Parse(trimmed);
            var root = doc.RootElement;

            foreach (var prop in root.EnumerateObject())
            {
                if (prop.Name.Equals("success", StringComparison.OrdinalIgnoreCase) ||
                    prop.Name.Equals("isSuccess", StringComparison.OrdinalIgnoreCase) ||
                    prop.Name.Equals("status", StringComparison.OrdinalIgnoreCase) ||
                    prop.Name.Equals("valid", StringComparison.OrdinalIgnoreCase) ||
                    prop.Name.Equals("isValid", StringComparison.OrdinalIgnoreCase))
                {
                    if (prop.Value.ValueKind == JsonValueKind.False)
                    {
                        var msg = ReadString(root, "message", "msg", "error") ?? "Invalid email or password.";
                        return (false, null, msg);
                    }
                    if (prop.Value.ValueKind == JsonValueKind.String && LooksLikeFailure(prop.Value.GetString()))
                    {
                        var msg = ReadString(root, "message", "msg", "error") ?? "Invalid email or password.";
                        return (false, null, msg);
                    }
                }
            }

            var memberFromObj = ParseSingle<MemberDto>(trimmed);
            if (memberFromObj is not null && !string.IsNullOrWhiteSpace(memberFromObj.PhoneNumber))
            {
                return (true, memberFromObj, "Signed in.");
            }

            var objMessage = ReadString(root, "message", "msg", "error");
            if (LooksLikeFailure(objMessage))
            {
                return (false, null, objMessage ?? "Invalid email or password.");
            }
        }
        else if (LooksLikeFailure(trimmed))
        {
            return (false, null, "Invalid email or password.");
        }

        // Fallback when CheckEmailPassword returns true/success without a member payload
        var lookedUp = await FindMemberByEmailAsync(email.Trim(), ct);
        if (lookedUp is null || string.IsNullOrWhiteSpace(lookedUp.PhoneNumber))
        {
            return (false, null, "Account verified, but member phone number could not be retrieved.");
        }

        return (true, lookedUp, "Signed in.");
    }

    public async Task<MemberDto?> FindMemberByEmailAsync(string email, CancellationToken ct = default)
    {
        var json = JsonSerializer.Serialize(new { Email = email.Trim() }, JsonOpts);
        using var content = new StringContent(json, Encoding.UTF8, "application/json");
        using var response = await _http.PostAsync("/api/ManageMember/FindMemberByEmail", content, ct);
        var body = await response.Content.ReadAsStringAsync(ct);

        if (!response.IsSuccessStatusCode || string.IsNullOrWhiteSpace(body))
        {
            return null;
        }

        return ParseSingle<MemberDto>(body);
    }

    // ---------- W2: Member Details & History ----------

    public async Task<MemberDetailsDto?> GetMemberDetailsAsync(string phoneNumber, CancellationToken ct = default)
    {
        var json = JsonSerializer.Serialize(new { PhoneNumber = phoneNumber.Trim() }, JsonOpts);
        using var content = new StringContent(json, Encoding.UTF8, "application/json");
        using var response = await _http.PostAsync("/api/MemberDetails/GetMemberDetails", content, ct);
        var body = await response.Content.ReadAsStringAsync(ct);

        if (!response.IsSuccessStatusCode)
        {
            throw new InvalidOperationException(
                $"Could not load points balance (HTTP {(int)response.StatusCode}): {TrimError(body)}");
        }

        return ParseSingle<MemberDetailsDto>(body);
    }

    public async Task<List<HistoryItemViewModel>> GetHistoryByPhoneAsync(string phoneNumber, CancellationToken ct = default)
    {
        var json = JsonSerializer.Serialize(new { PhoneNumber = phoneNumber.Trim() }, JsonOpts);
        using var content = new StringContent(json, Encoding.UTF8, "application/json");
        using var response = await _http.PostAsync("/api/History/GetAllRecordByPhoneNumber", content, ct);
        var body = await response.Content.ReadAsStringAsync(ct);

        if (!response.IsSuccessStatusCode)
        {
            throw new InvalidOperationException(
                $"Could not load transaction history (HTTP {(int)response.StatusCode}): {TrimError(body)}");
        }

        return ParseHistoryItems(body)
            .OrderByDescending(x => x.Date ?? DateTime.MinValue)
            .ToList();
    }

    // ---------- W3: Rewards ----------

    public async Task<List<RewardDto>> GetRewardsAsync(CancellationToken ct = default)
    {
        using var response = await _http.GetAsync("/api/MemberReward/GetRewards", ct);
        var body = await response.Content.ReadAsStringAsync(ct);

        if (!response.IsSuccessStatusCode)
        {
            throw new InvalidOperationException(
                $"Could not load rewards (HTTP {(int)response.StatusCode}): {TrimError(body)}");
        }

        return ParseList<RewardDto>(body)
            .OrderBy(r => r.Point ?? int.MaxValue)
            .ToList();
    }

    // ---------- W4*: Edit Profile ----------

    public async Task<(bool Ok, string Message)> EditProfileAsync(MemberEditRequest payload, CancellationToken ct = default)
    {
        var json = JsonSerializer.Serialize(payload, JsonOpts);
        using var content = new StringContent(json, Encoding.UTF8, "application/json");
        using var response = await _http.PostAsync("/api/MemberAccount/MemberEditProfile", content, ct);
        var body = await response.Content.ReadAsStringAsync(ct);

        if (!response.IsSuccessStatusCode)
        {
            return (false, $"Could not update profile (HTTP {(int)response.StatusCode}): {TrimError(body)}");
        }

        return (true, "Profile updated.");
    }

    // ---------- Flexible JSON Parsers ----------

    private static List<HistoryItemViewModel> ParseHistoryItems(string rawBody)
    {
        var items = new List<HistoryItemViewModel>();
        var trimmed = rawBody.Trim();
        if (string.IsNullOrEmpty(trimmed) || (!trimmed.StartsWith('[') && !trimmed.StartsWith('{')))
        {
            return items;
        }

        using var doc = JsonDocument.Parse(trimmed);
        var root = doc.RootElement;

        if (root.ValueKind == JsonValueKind.Array)
        {
            foreach (var elem in root.EnumerateArray())
            {
                if (elem.ValueKind == JsonValueKind.Object)
                {
                    items.Add(MapHistoryElement(elem, null));
                }
            }
            return items;
        }

        if (root.ValueKind == JsonValueKind.Object)
        {
            foreach (var prop in root.EnumerateObject())
            {
                if (prop.Value.ValueKind == JsonValueKind.Array)
                {
                    foreach (var elem in prop.Value.EnumerateArray())
                    {
                        if (elem.ValueKind == JsonValueKind.Object)
                        {
                            items.Add(MapHistoryElement(elem, prop.Name));
                        }
                    }
                }
            }
        }

        return items;
    }

    private static HistoryItemViewModel MapHistoryElement(JsonElement obj, string? categoryHint)
    {
        var typeText = ReadString(obj, "Type", "RecordType", "TransactionType") ?? categoryHint ?? "Activity";
        var description = ReadString(obj, "Description", "Desc", "Title", "Name", "Msg", "PaymentMethod");

        if (string.IsNullOrWhiteSpace(description))
        {
            description = typeText switch
            {
                var t when t.Contains("top", StringComparison.OrdinalIgnoreCase) => "Wallet top-up",
                var t when t.Contains("spend", StringComparison.OrdinalIgnoreCase) || t.Contains("pay", StringComparison.OrdinalIgnoreCase) => "Purchase",
                var t when t.Contains("redeem", StringComparison.OrdinalIgnoreCase) || t.Contains("voucher", StringComparison.OrdinalIgnoreCase) => "Reward / voucher redeemed",
                var t when t.Contains("point", StringComparison.OrdinalIgnoreCase) => "Points awarded",
                var t when t.Contains("stamp", StringComparison.OrdinalIgnoreCase) => "Stamp activity",
                _ => "Transaction"
            };
        }

        var dateRaw = ReadString(
            obj,
            "DateAssign", "SpendTime", "RedeemDate", "CreateDate",
            "UseDate", "ClaimDate", "ReceiveDate", "TransactionDate", "Date");

        DateTime? parsedDate = null;
        if (!string.IsNullOrWhiteSpace(dateRaw) &&
            DateTime.TryParse(dateRaw, CultureInfo.InvariantCulture, DateTimeStyles.AssumeLocal, out var dt))
        {
            parsedDate = dt;
        }

        var points = ReadInt(obj, "Point", "RewardPoint", "Points", "TotalAssignStamp");
        var subtotal = ReadDecimal(obj, "Amount", "AmountMemberSpend");
        var discount = ReadDecimal(obj, "DiscountAmount");
        var total = ReadDecimal(obj, "GrandAmount", "Amount", "TopupAmount", "AmountMemberSpend");
        var paymentMethod = ReadString(obj, "PaymentMethod");
        var status = ReadString(obj, "Status");
        if (string.IsNullOrWhiteSpace(status))
        {
            var isPaid = ReadString(obj, "IsPaid");
            if (string.Equals(isPaid, "true", StringComparison.OrdinalIgnoreCase) || isPaid == "1")
            {
                status = "Paid";
            }
        }
        var merchantId = ReadString(obj, "MerchantId", "Merchant_Id");
        var reference = ReadString(obj, "ReferenceNumber", "PointRecordId", "SpendId", "TopUpId", "AssignRecordId", "StampTransactionRecordID", "Id");
        var staff = ReadString(obj, "StaffName");

        return new HistoryItemViewModel
        {
            Date = parsedDate,
            Description = description,
            TypeLabel = typeText,
            Points = points,
            SubtotalAmount = subtotal,
            DiscountAmount = discount,
            Amount = total,
            PaymentMethod = paymentMethod,
            Status = status,
            MerchantId = merchantId,
            Reference = reference,
            StaffName = staff
        };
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
                    new[] { "data", "result", "item", "value", "member", "user" }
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

    private static string? ReadString(JsonElement obj, params string[] keys)
    {
        foreach (var key in keys)
        {
            foreach (var prop in obj.EnumerateObject())
            {
                if (prop.Name.Equals(key, StringComparison.OrdinalIgnoreCase))
                {
                    return prop.Value.ValueKind switch
                    {
                        JsonValueKind.String => prop.Value.GetString(),
                        JsonValueKind.Number => prop.Value.GetRawText(),
                        _ => null
                    };
                }
            }
        }
        return null;
    }

    private static int? ReadInt(JsonElement obj, params string[] keys)
    {
        foreach (var key in keys)
        {
            foreach (var prop in obj.EnumerateObject())
            {
                if (prop.Name.Equals(key, StringComparison.OrdinalIgnoreCase))
                {
                    if (prop.Value.ValueKind == JsonValueKind.Number && prop.Value.TryGetInt32(out var n)) return n;
                    if (prop.Value.ValueKind == JsonValueKind.String && int.TryParse(prop.Value.GetString(), out var s)) return s;
                }
            }
        }
        return null;
    }

    private static decimal? ReadDecimal(JsonElement obj, params string[] keys)
    {
        foreach (var key in keys)
        {
            foreach (var prop in obj.EnumerateObject())
            {
                if (prop.Name.Equals(key, StringComparison.OrdinalIgnoreCase))
                {
                    if (prop.Value.ValueKind == JsonValueKind.Number && prop.Value.TryGetDecimal(out var d)) return d;
                    if (prop.Value.ValueKind == JsonValueKind.String && decimal.TryParse(prop.Value.GetString(), NumberStyles.Any, CultureInfo.InvariantCulture, out var s)) return s;
                }
            }
        }
        return null;
    }

    private static bool LooksLikeFailure(string? text)
    {
        if (string.IsNullOrWhiteSpace(text)) return false;
        var lower = text.ToLowerInvariant();
        return lower.Contains("invalid") ||
               lower.Contains("wrong") ||
               lower.Contains("fail") ||
               lower.Contains("not found") ||
               lower.Contains("incorrect") ||
               lower.Contains("error") ||
               lower == "false";
    }

    private static string TrimError(string body)
    {
        if (string.IsNullOrWhiteSpace(body)) return "No error details returned.";
        var clean = body.Trim();
        return clean.Length > 180 ? clean[..180] + "..." : clean;
    }
}