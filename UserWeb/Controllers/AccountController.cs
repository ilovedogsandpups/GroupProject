using System.Security.Claims;
using Microsoft.AspNetCore.Authentication;
using Microsoft.AspNetCore.Authentication.Cookies;
using Microsoft.AspNetCore.Mvc;
using UserWeb.Models;
using UserWeb.Services;

namespace UserWeb.Controllers;

public class AccountController : Controller
{
    private readonly LoyaltyApiClient _api;
    private readonly JwtTokenService _tokens;

    public AccountController(LoyaltyApiClient api, JwtTokenService tokens)
    {
        _api = api;
        _tokens = tokens;
    }

    [HttpGet]
    public IActionResult Login()
    {
        if (User.Identity?.IsAuthenticated == true)
        {
            return RedirectToAction("Index", "Home");
        }

        return View(new LoginViewModel { MissingCredentials = !_tokens.HasCredentials });
    }

    [HttpPost]
    [ValidateAntiForgeryToken]
    public async Task<IActionResult> Login(LoginViewModel model, CancellationToken ct)
    {
        model.MissingCredentials = !_tokens.HasCredentials;

        if (!_tokens.HasCredentials)
        {
            model.ErrorMessage = "JWT credentials are missing. Add JwtUserName and JwtPassword to UserWeb/appsettings.Local.json.";
            return View(model);
        }

        if (!ModelState.IsValid)
        {
            model.ErrorMessage = ModelState.Values.SelectMany(v => v.Errors).FirstOrDefault()?.ErrorMessage
                ?? "Enter both email and password.";
            return View(model);
        }

        try
        {
            var (ok, member, message) = await _api.CheckEmailPasswordAsync(model.Email, model.Password, ct);
            if (!ok || member is null || string.IsNullOrWhiteSpace(member.PhoneNumber))
            {
                model.ErrorMessage = message;
                model.Password = "";
                return View(model);
            }

            var claims = new List<Claim>
            {
                new(ClaimTypes.NameIdentifier, member.PhoneNumber.Trim()),
                new(ClaimTypes.Name, string.IsNullOrWhiteSpace(member.Name) ? model.Email.Trim() : member.Name.Trim()),
                new(ClaimTypes.Email, string.IsNullOrWhiteSpace(member.Email) ? model.Email.Trim() : member.Email.Trim())
            };

            var identity = new ClaimsIdentity(claims, CookieAuthenticationDefaults.AuthenticationScheme);
            await HttpContext.SignInAsync(
                CookieAuthenticationDefaults.AuthenticationScheme,
                new ClaimsPrincipal(identity));

            TempData["Success"] = $"Welcome back, {claims[1].Value}!";
            return RedirectToAction("Index", "Home");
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