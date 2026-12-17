using AdminPortal.Models;
using AdminPortal.Services;
using Microsoft.AspNetCore.Mvc;
using Microsoft.AspNetCore.Authorization;


namespace AdminPortal.Controllers;
[Authorize]
public class MembersController : Controller
{
    private readonly LoyaltyApiClient _api;
    private readonly JwtTokenService _tokens;

    public MembersController(LoyaltyApiClient api, JwtTokenService tokens)
    {
        _api = api;
        _tokens = tokens;
    }

    [HttpGet]
    public async Task<IActionResult> Index(string? search, string? status, CancellationToken ct)
    {
        var vm = new MembersIndexViewModel
        {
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
            var all = await _api.GetAllMembersAsync(ct);

            vm.TotalCount = all.Count;
            vm.ActiveCount = all.Count(m => IsActive(m.AccountStatus));
            vm.InactiveCount = vm.TotalCount - vm.ActiveCount;

            IEnumerable<MemberDto> filtered = all;

            if (!string.IsNullOrWhiteSpace(vm.Search))
            {
                filtered = filtered.Where(m =>
                    (m.Name?.Contains(vm.Search, StringComparison.OrdinalIgnoreCase) ?? false) ||
                    (m.PhoneNumber?.Contains(vm.Search, StringComparison.OrdinalIgnoreCase) ?? false) ||
                    (m.Email?.Contains(vm.Search, StringComparison.OrdinalIgnoreCase) ?? false));
            }

            if (vm.StatusFilter.Equals("Active", StringComparison.OrdinalIgnoreCase))
            {
                filtered = filtered.Where(m => IsActive(m.AccountStatus));
            }
            else if (vm.StatusFilter.Equals("Inactive", StringComparison.OrdinalIgnoreCase))
            {
                filtered = filtered.Where(m => !IsActive(m.AccountStatus));
            }

            vm.Members = filtered
                .OrderByDescending(m => m.RegisterTime ?? DateTime.MinValue)
                .ThenBy(m => m.Name ?? "")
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
    public async Task<IActionResult> Create(MemberFormViewModel form, CancellationToken ct)
    {
        if (!ModelState.IsValid)
        {
            TempData["Error"] = FirstValidationError();
            return RedirectToAction(nameof(Index));
        }

        if (string.IsNullOrWhiteSpace(form.Password) || form.Password.Length < 6)
        {
            TempData["Error"] = "Password must be at least 6 characters for a new member.";
            return RedirectToAction(nameof(Index));
        }

        try
        {
            var payload = new NewMemberRequest
            {
                Id = 0,
                Name = form.Name.Trim(),
                Email = form.Email.Trim(),
                PhoneNumber = form.PhoneNumber.Trim(),
                BirthDate = string.IsNullOrWhiteSpace(form.BirthDate) ? null : form.BirthDate.Trim(),
                Tier = string.IsNullOrWhiteSpace(form.Tier) ? "Member" : form.Tier.Trim(),
                AccountStatus = string.IsNullOrWhiteSpace(form.AccountStatus) ? "Active" : form.AccountStatus.Trim(),
                Password = form.Password,
                EmailSubcribe = "false",
                NotificationStatus = "Active"
            };

            var (ok, message) = await _api.CreateMemberAsync(payload, ct);
            TempData[ok ? "Success" : "Error"] = message;
        }
        catch (Exception ex)
        {
            TempData["Error"] = ex.Message;
        }

        return RedirectToAction(nameof(Index));
    }

    [HttpPost]
    [ValidateAntiForgeryToken]
    public async Task<IActionResult> Edit(MemberFormViewModel form, CancellationToken ct)
    {
        if (!ModelState.IsValid || form.Id <= 0)
        {
            TempData["Error"] = form.Id <= 0 ? "Invalid member record." : FirstValidationError();
            return RedirectToAction(nameof(Index));
        }

        try
        {
            var existing = await _api.FindMemberByIdAsync(form.Id, ct);
            if (existing is null)
            {
                TempData["Error"] = "Member not found on the API.";
                return RedirectToAction(nameof(Index));
            }

            var payload = new MemberParamRequest
            {
                Id = existing.Id,
                UserId = existing.UserId,
                Name = form.Name.Trim(),
                Email = form.Email.Trim(),
                PhoneNumber = form.PhoneNumber.Trim(),
                BirthDate = string.IsNullOrWhiteSpace(form.BirthDate) ? existing.BirthDate : form.BirthDate.Trim(),
                ReferralCode = existing.ReferralCode,
                ReferralBy = existing.ReferralBy,
                Password = string.IsNullOrWhiteSpace(form.Password) ? existing.Password : form.Password,
                Tier = string.IsNullOrWhiteSpace(form.Tier) ? existing.Tier : form.Tier.Trim(),
                Image = existing.Image,
                ImageByte = existing.ImageByte,
                FirstLogin = existing.FirstLogin,
                EmailSubcribe = existing.EmailSubcribe,
                NotificationStatus = existing.NotificationStatus,
                AccountStatus = string.IsNullOrWhiteSpace(form.AccountStatus) ? existing.AccountStatus : form.AccountStatus.Trim(),
                RegisterTime = existing.RegisterTime ?? DateTime.UtcNow,
                DeviceId = existing.DeviceId
            };

            var (ok, message) = await _api.EditMemberAsync(payload, ct);
            TempData[ok ? "Success" : "Error"] = message;
        }
        catch (Exception ex)
        {
            TempData["Error"] = ex.Message;
        }

        return RedirectToAction(nameof(Index));
    }

    private string FirstValidationError() =>
        ModelState.Values.SelectMany(v => v.Errors).FirstOrDefault()?.ErrorMessage
        ?? "Please check the required fields and try again.";

    private static bool IsActive(string? status) =>
        string.Equals(status?.Trim(), "Active", StringComparison.OrdinalIgnoreCase);
}