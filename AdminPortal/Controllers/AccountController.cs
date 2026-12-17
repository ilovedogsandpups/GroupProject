using System.Security.Claims;
using AdminPortal.Models;
using AdminPortal.Services;
using Microsoft.AspNetCore.Authentication;
using Microsoft.AspNetCore.Authentication.Cookies;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;

namespace AdminPortal.Controllers;

public class AccountController : Controller
{
    private readonly LoyaltyApiClient _api;
    private readonly JwtTokenService _tokens;

    public AccountController(LoyaltyApiClient api, JwtTokenService tokens)
    {
        _api = api;
        _tokens = tokens;
    }

    [AllowAnonymous]
    [HttpGet]
    public IActionResult Login(string? returnUrl = null)
    {
        if (User.Identity?.IsAuthenticated == true)
        {
            return RedirectToAction("Index", "Members");
        }

        return View(new AdminLoginViewModel
        {
            ReturnUrl = returnUrl,
            MissingCredentials = !_tokens.HasCredentials
        });
    }

    [AllowAnonymous]
    [HttpPost]
    [ValidateAntiForgeryToken]
    public async Task<IActionResult> Login(AdminLoginViewModel model, CancellationToken ct)
    {
        model.MissingCredentials = !_tokens.HasCredentials;

        if (!_tokens.HasCredentials)
        {
            model.ErrorMessage = "JWT credentials are missing. Add JwtUserName and JwtPassword to AdminPortal/appsettings.Local.json.";
            model.Password = "";
            return View(model);
        }

        if (!ModelState.IsValid)
        {
            model.ErrorMessage = ModelState.Values.SelectMany(v => v.Errors).FirstOrDefault()?.ErrorMessage
                ?? "Enter both username and password.";
            model.Password = "";
            return View(model);
        }

        try
        {
            var (ok, user, message) = await _api.VerifyAdminUserAsync(model.UserName, model.Password, ct);
            if (!ok || user is null)
            {
                model.ErrorMessage = message;
                model.Password = "";
                return View(model);
            }

            var displayName = string.IsNullOrWhiteSpace(user.UserName) ? model.UserName.Trim() : user.UserName.Trim();
            var claims = new List<Claim>
            {
                new(ClaimTypes.NameIdentifier, user.UserId.ToString()),
                new(ClaimTypes.Name, displayName),
                new(ClaimTypes.Role, "Admin")
            };

            var identity = new ClaimsIdentity(claims, CookieAuthenticationDefaults.AuthenticationScheme);
            await HttpContext.SignInAsync(
                CookieAuthenticationDefaults.AuthenticationScheme,
                new ClaimsPrincipal(identity));

            TempData["Success"] = $"Signed in as {displayName}.";

            if (!string.IsNullOrWhiteSpace(model.ReturnUrl) && Url.IsLocalUrl(model.ReturnUrl))
            {
                return Redirect(model.ReturnUrl);
            }

            return RedirectToAction("Index", "Members");
        }
        catch (Exception ex)
        {
            model.ErrorMessage = ex.Message;
            model.Password = "";
            return View(model);
        }
    }

    [HttpPost]
    [ValidateAntiForgeryToken]
    public async Task<IActionResult> Logout()
    {
        await HttpContext.SignOutAsync(CookieAuthenticationDefaults.AuthenticationScheme);
        return RedirectToAction(nameof(Login));
    }
}