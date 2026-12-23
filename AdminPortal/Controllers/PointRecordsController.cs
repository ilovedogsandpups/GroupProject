using AdminPortal.Models;
using AdminPortal.Services;
using Microsoft.AspNetCore.Mvc;
using Microsoft.AspNetCore.Authorization;

namespace AdminPortal.Controllers;
[Authorize]
public class PointRecordsController : Controller
{
    private readonly LoyaltyApiClient _api;
    private readonly JwtTokenService _tokens;

    public PointRecordsController(LoyaltyApiClient api, JwtTokenService tokens)
    {
        _api = api;
        _tokens = tokens;
    }

    [HttpGet]
    public async Task<IActionResult> Index(string? search, CancellationToken ct)
    {
        var vm = new PointRecordsIndexViewModel
        {
            Search = search?.Trim(),
            MissingCredentials = !_tokens.HasCredentials
        };

        if (!_tokens.HasCredentials)
        {
            vm.ApiError = "JWT credentials are not configured yet. Add JwtUserName and JwtPassword to AdminPortal/appsettings.Local.json and refresh.";
            return View(vm);
        }

        try
        {
            var all = await _api.GetAllPointAssignRecordsAsync(ct);

            vm.TotalRecords = all.Count;
            vm.TotalPointsAwarded = all.Sum(r => r.Point);
            vm.UniqueCustomers = all
                .Select(r => string.IsNullOrWhiteSpace(r.MemberPhone) ? r.MemberName : r.MemberPhone)
                .Where(k => !string.IsNullOrWhiteSpace(k))
                .Distinct(StringComparer.OrdinalIgnoreCase)
                .Count();

            IEnumerable<PointRecordDto> filtered = all;
            if (!string.IsNullOrWhiteSpace(vm.Search))
            {
                filtered = filtered.Where(r =>
                    (r.MemberName?.Contains(vm.Search, StringComparison.OrdinalIgnoreCase) ?? false) ||
                    (r.MemberPhone?.Contains(vm.Search, StringComparison.OrdinalIgnoreCase) ?? false) ||
                    (r.StaffName?.Contains(vm.Search, StringComparison.OrdinalIgnoreCase) ?? false) ||
                    (r.Description?.Contains(vm.Search, StringComparison.OrdinalIgnoreCase) ?? false) ||
                    (r.MerchantId?.Contains(vm.Search, StringComparison.OrdinalIgnoreCase) ?? false));
            }

            vm.Records = filtered
                .OrderByDescending(r => r.DateAssign ?? DateTime.MinValue)
                .ThenByDescending(r => r.Id)
                .ToList();
        }
        catch (Exception ex)
        {
            vm.ApiError = ex.Message;
        }

        return View(vm);
    }
}