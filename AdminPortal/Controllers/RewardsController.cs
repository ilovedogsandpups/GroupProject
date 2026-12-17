using AdminPortal.Models;
using AdminPortal.Services;
using Microsoft.AspNetCore.Mvc;
using Microsoft.AspNetCore.Authorization;

namespace AdminPortal.Controllers;
[Authorize]
public class RewardsController : Controller
{
    private readonly LoyaltyApiClient _api;
    private readonly JwtTokenService _tokens;

    public RewardsController(LoyaltyApiClient api, JwtTokenService tokens)
    {
        _api = api;
        _tokens = tokens;
    }

    [HttpGet]
    public async Task<IActionResult> Index(string? tab, string? search, string? status, CancellationToken ct)
    {
        var activeTab = string.Equals(tab?.Trim(), "rewards", StringComparison.OrdinalIgnoreCase)
            ? "rewards"
            : "vouchers";

        var vm = new RewardsIndexViewModel
        {
            ActiveTab = activeTab,
            Search = search?.Trim(),
            StatusFilter = string.IsNullOrWhiteSpace(status) ? "All" : status.Trim(),
            MissingCredentials = !_tokens.HasCredentials
        };

        if (!_tokens.HasCredentials)
        {
            vm.ApiError = "JWT credentials are not configured yet. Add JwtUserName and JwtPassword to AdminPortal/appsettings.Local.json and refresh.";
            return View(vm);
        }

        try
        {
            var vouchersTask = _api.GetAllVouchersAsync(ct);
            var rewardsTask = _api.GetAllRewardsAsync(ct);
            await Task.WhenAll(vouchersTask, rewardsTask);

            var allVouchers = vouchersTask.Result;
            var allRewards = rewardsTask.Result;

            vm.TotalVouchers = allVouchers.Count;
            vm.ExpiredVouchers = allVouchers.Count(IsExpired);
            vm.ActiveVouchers = vm.TotalVouchers - vm.ExpiredVouchers;
            vm.TotalRewards = allRewards.Count;

            vm.Vouchers = ApplyFilters(allVouchers, vm.Search, vm.StatusFilter)
                .OrderByDescending(v => v.CreateDate ?? DateTime.MinValue)
                .ThenByDescending(v => v.Id)
                .ToList();

            vm.Rewards = ApplyFilters(allRewards, vm.Search, vm.StatusFilter)
                .OrderBy(r => r.Point ?? int.MaxValue)
                .ThenByDescending(r => r.Id)
                .ToList();
        }
        catch (Exception ex)
        {
            vm.ApiError = ex.Message;
        }

        return View(vm);
    }

    [HttpPost]
    [ValidateAntiForgeryToken]
    public async Task<IActionResult> CreateVoucher(VoucherFormViewModel form, CancellationToken ct)
    {
        if (!ModelState.IsValid)
        {
            TempData["Error"] = FirstValidationError();
            return RedirectToAction(nameof(Index), new { tab = "vouchers" });
        }

        try
        {
            var payload = new CreateRewardRequest
            {
                Name = form.Name.Trim(),
                Title = form.Name.Trim(),
                ShortTitle = form.Name.Trim(),
                Description = form.Description?.Trim(),
                Point = form.Point ?? 0,
                Status = string.IsNullOrWhiteSpace(form.Status) ? "Active" : form.Status.Trim(),
                CreateDate = DateTime.UtcNow,
                ExpireDate = form.ExpireDate,
                Image = string.IsNullOrWhiteSpace(form.Image) ? null : form.Image.Trim(),
                TnC = string.IsNullOrWhiteSpace(form.TnC) ? null : form.TnC.Trim(),
                Category = "Voucher"
            };

            var (ok, message) = await _api.CreateVoucherAsync(payload, form.DiscountAmount.Trim(), ct);
            TempData[ok ? "Success" : "Error"] = message;
        }
        catch (Exception ex)
        {
            TempData["Error"] = ex.Message;
        }

        return RedirectToAction(nameof(Index), new { tab = "vouchers" });
    }

    [HttpPost]
    [ValidateAntiForgeryToken]
    public async Task<IActionResult> EditVoucher(VoucherFormViewModel form, CancellationToken ct)
    {
        if (!ModelState.IsValid || form.Id <= 0)
        {
            TempData["Error"] = form.Id <= 0 ? "Invalid voucher record." : FirstValidationError();
            return RedirectToAction(nameof(Index), new { tab = "vouchers" });
        }

        try
        {
            var existing = await _api.GetVoucherByIdAsync(form.Id, ct);
            if (existing is null)
            {
                var list = await _api.GetAllVouchersAsync(ct);
                existing = list.FirstOrDefault(v => v.Id == form.Id);
            }

            if (existing is null)
            {
                TempData["Error"] = "Voucher not found on the API.";
                return RedirectToAction(nameof(Index), new { tab = "vouchers" });
            }

            existing.Name = form.Name.Trim();
            existing.Title = string.IsNullOrWhiteSpace(existing.Title) ? form.Name.Trim() : form.Name.Trim();
            existing.ShortTitle = string.IsNullOrWhiteSpace(existing.ShortTitle) ? form.Name.Trim() : existing.ShortTitle;
            existing.Description = form.Description?.Trim();
            existing.DiscountAmount = form.DiscountAmount.Trim();
            existing.ExpireDate = form.ExpireDate ?? existing.ExpireDate;
            existing.Point = form.Point ?? existing.Point ?? 0;
            existing.Status = string.IsNullOrWhiteSpace(form.Status) ? existing.Status : form.Status.Trim();
            existing.Image = string.IsNullOrWhiteSpace(form.Image) ? existing.Image : form.Image.Trim();
            existing.TnC = form.TnC?.Trim() ?? existing.TnC;

            var (ok, message) = await _api.EditVoucherAsync(existing, ct);
            TempData[ok ? "Success" : "Error"] = message;
        }
        catch (Exception ex)
        {
            TempData["Error"] = ex.Message;
        }

        return RedirectToAction(nameof(Index), new { tab = "vouchers" });
    }

    [HttpPost]
    [ValidateAntiForgeryToken]
    public async Task<IActionResult> CreateReward(RewardFormViewModel form, CancellationToken ct)
    {
        if (!ModelState.IsValid)
        {
            TempData["Error"] = FirstValidationError();
            return RedirectToAction(nameof(Index), new { tab = "rewards" });
        }

        try
        {
            var payload = new CreateRewardRequest
            {
                Name = form.Name.Trim(),
                Title = form.Name.Trim(),
                ShortTitle = form.Name.Trim(),
                Description = form.Description?.Trim(),
                Point = form.Point ?? 0,
                Status = string.IsNullOrWhiteSpace(form.Status) ? "Active" : form.Status.Trim(),
                Category = string.IsNullOrWhiteSpace(form.Category) ? "Reward" : form.Category.Trim(),
                CreateDate = DateTime.UtcNow,
                ExpireDate = form.ExpireDate,
                Image = string.IsNullOrWhiteSpace(form.Image) ? null : form.Image.Trim(),
                TnC = string.IsNullOrWhiteSpace(form.TnC) ? null : form.TnC.Trim()
            };

            var (ok, message) = await _api.CreateRewardAsync(payload, ct);
            TempData[ok ? "Success" : "Error"] = message;
        }
        catch (Exception ex)
        {
            TempData["Error"] = ex.Message;
        }

        return RedirectToAction(nameof(Index), new { tab = "rewards" });
    }

    [HttpPost]
    [ValidateAntiForgeryToken]
    public async Task<IActionResult> EditReward(RewardFormViewModel form, CancellationToken ct)
    {
        if (!ModelState.IsValid || form.Id <= 0)
        {
            TempData["Error"] = form.Id <= 0 ? "Invalid reward record." : FirstValidationError();
            return RedirectToAction(nameof(Index), new { tab = "rewards" });
        }

        try
        {
            var existing = await _api.GetRewardByIdAsync(form.Id, ct);
            if (existing is null)
            {
                var list = await _api.GetAllRewardsAsync(ct);
                existing = list.FirstOrDefault(r => r.Id == form.Id);
            }

            if (existing is null)
            {
                TempData["Error"] = "Reward not found on the API.";
                return RedirectToAction(nameof(Index), new { tab = "rewards" });
            }

            existing.Name = form.Name.Trim();
            existing.Title = form.Name.Trim();
            existing.Description = form.Description?.Trim();
            existing.Point = form.Point ?? 0;
            existing.ExpireDate = form.ExpireDate;
            existing.Status = string.IsNullOrWhiteSpace(form.Status) ? existing.Status : form.Status.Trim();
            existing.Category = string.IsNullOrWhiteSpace(form.Category) ? existing.Category : form.Category.Trim();
            existing.Image = string.IsNullOrWhiteSpace(form.Image) ? existing.Image : form.Image.Trim();
            existing.TnC = form.TnC?.Trim() ?? existing.TnC;

            var (ok, message) = await _api.EditRewardAsync(existing, ct);
            TempData[ok ? "Success" : "Error"] = message;
        }
        catch (Exception ex)
        {
            TempData["Error"] = ex.Message;
        }

        return RedirectToAction(nameof(Index), new { tab = "rewards" });
    }

    [HttpPost]
    [ValidateAntiForgeryToken]
    public async Task<IActionResult> DeleteReward(int id, string? name, CancellationToken ct)
    {
        if (id <= 0)
        {
            TempData["Error"] = "Invalid reward ID.";
            return RedirectToAction(nameof(Index), new { tab = "rewards" });
        }

        try
        {
            var (ok, message) = await _api.DeleteRewardAsync(id, name, ct);
            TempData[ok ? "Success" : "Error"] = message;
        }
        catch (Exception ex)
        {
            TempData["Error"] = ex.Message;
        }

        return RedirectToAction(nameof(Index), new { tab = "rewards" });
    }

    private static IEnumerable<RewardDto> ApplyFilters(List<RewardDto> source, string? search, string statusFilter)
    {
        IEnumerable<RewardDto> q = source;

        if (!string.IsNullOrWhiteSpace(search))
        {
            q = q.Where(item =>
                (item.Name?.Contains(search, StringComparison.OrdinalIgnoreCase) ?? false) ||
                (item.Title?.Contains(search, StringComparison.OrdinalIgnoreCase) ?? false) ||
                (item.Description?.Contains(search, StringComparison.OrdinalIgnoreCase) ?? false) ||
                (item.DiscountAmount?.Contains(search, StringComparison.OrdinalIgnoreCase) ?? false) ||
                (item.Category?.Contains(search, StringComparison.OrdinalIgnoreCase) ?? false));
        }

        if (statusFilter.Equals("Active", StringComparison.OrdinalIgnoreCase))
        {
            q = q.Where(item => !IsExpired(item));
        }
        else if (statusFilter.Equals("Expired", StringComparison.OrdinalIgnoreCase))
        {
            q = q.Where(IsExpired);
        }

        return q;
    }

    private static bool IsExpired(RewardDto item) =>
        item.ExpireDate.HasValue && item.ExpireDate.Value.Date < DateTime.Today;

    private string FirstValidationError() =>
        ModelState.Values.SelectMany(v => v.Errors).FirstOrDefault()?.ErrorMessage
        ?? "Please check the required fields and try again.";
}