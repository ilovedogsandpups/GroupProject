using System.Security.Claims;
using Microsoft.AspNetCore.Authentication;
using Microsoft.AspNetCore.Authentication.Cookies;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using UserWeb.Models;
using UserWeb.Services;

namespace UserWeb.Controllers;

[Authorize]
public class HomeController : Controller
{
    private readonly LoyaltyApiClient _api;

    public HomeController(LoyaltyApiClient api)
    {
        _api = api;
    }

    [HttpGet]
    public async Task<IActionResult> Index(CancellationToken ct)
    {
        var phone = User.FindFirstValue(ClaimTypes.NameIdentifier) ?? "";
        var vm = new HomeViewModel
        {
            PhoneNumber = phone,
            DisplayName = User.FindFirstValue(ClaimTypes.Name) ?? "Member"
        };

        try
        {
            var memberTask = _api.GetMemberDetailsAsync(phone, ct);
            var historyTask = _api.GetHistoryByPhoneAsync(phone, ct);
            var rewardsTask = _api.GetRewardsAsync(ct);

            await Task.WhenAll(memberTask, historyTask, rewardsTask);

            vm.Member = memberTask.Result;
            vm.History = historyTask.Result;
            vm.Rewards = rewardsTask.Result;

            if (!string.IsNullOrWhiteSpace(vm.Member?.Name))
            {
                vm.DisplayName = vm.Member.Name!;
            }
        }
        catch (Exception ex)
        {
            vm.ApiError = ex.Message;
        }

        return View(vm);
    }

    [HttpGet]
    public async Task<IActionResult> Profile(CancellationToken ct)
    {
        var phone = User.FindFirstValue(ClaimTypes.NameIdentifier) ?? "";
        var vm = new ProfileViewModel
        {
            PhoneNumber = phone,
            UserName = User.FindFirstValue(ClaimTypes.Name) ?? "",
            Email = User.FindFirstValue(ClaimTypes.Email) ?? ""
        };

        try
        {
            var details = await _api.GetMemberDetailsAsync(phone, ct);
            if (details is not null)
            {
                vm.UserName = details.Name ?? vm.UserName;
                vm.Email = details.Email ?? vm.Email;
                vm.Birthday = NormalizeDate(details.BirthDate);
                vm.Tier = details.Tier;
                vm.Points = details.Point ?? 0;
            }
        }
        catch (Exception ex)
        {
            vm.ApiError = ex.Message;
        }

        return View(vm);
    }

    [HttpPost]
    [ValidateAntiForgeryToken]
    public async Task<IActionResult> Profile(ProfileViewModel form, CancellationToken ct)
    {
        var phone = User.FindFirstValue(ClaimTypes.NameIdentifier) ?? "";
        form.PhoneNumber = phone;

        if (!ModelState.IsValid)
        {
            form.ApiError = ModelState.Values.SelectMany(v => v.Errors).FirstOrDefault()?.ErrorMessage
                ?? "Please check your profile details.";
            return View(form);
        }

        try
        {
            var existing = await _api.GetMemberDetailsAsync(phone, ct);
            var payload = new MemberEditRequest
            {
                PhoneNumber = phone,
                UserName = form.UserName.Trim(),
                Email = form.Email.Trim(),
                Birthday = string.IsNullOrWhiteSpace(form.Birthday) ? existing?.BirthDate : form.Birthday.Trim(),
                ImageByte = existing?.ImageByte
            };

            var (ok, message) = await _api.EditProfileAsync(payload, ct);
            if (!ok)
            {
                form.ApiError = message;
                form.Tier = existing?.Tier;
                form.Points = existing?.Point ?? 0;
                return View(form);
            }

            // Refresh cookie claims so navbar and greeting reflect updated details immediately.
            var claims = new List<Claim>
            {
                new(ClaimTypes.NameIdentifier, phone),
                new(ClaimTypes.Name, form.UserName.Trim()),
                new(ClaimTypes.Email, form.Email.Trim())
            };

            var identity = new ClaimsIdentity(claims, CookieAuthenticationDefaults.AuthenticationScheme);
            await HttpContext.SignInAsync(
                CookieAuthenticationDefaults.AuthenticationScheme,
                new ClaimsPrincipal(identity));

            TempData["Success"] = message;
            return RedirectToAction(nameof(Profile));
        }
        catch (Exception ex)
        {
            form.ApiError = ex.Message;
            return View(form);
        }
    }

    private static string? NormalizeDate(string? raw)
    {
        if (string.IsNullOrWhiteSpace(raw)) return null;
        return DateTime.TryParse(raw, out var dt) ? dt.ToString("yyyy-MM-dd") : raw.Trim();
    }
}