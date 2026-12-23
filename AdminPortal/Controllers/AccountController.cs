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
    private readonly JwtTokenService _tokens;

    public AccountController(JwtTokenService tokens)
    {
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

        return View(new AdminLoginViewModel { ReturnUrl = returnUrl });
    }

    [AllowAnonymous]
    [HttpPost]
    [ValidateAntiForgeryToken]
    public async Task<IActionResult> Login(AdminLoginViewModel model, CancellationToken ct)
    {
        if (!ModelState.IsValid)
        {
            model.ErrorMessage = ModelState.Values.SelectMany(v => v.Errors).FirstOrDefault()?.ErrorMessage
                ?? "Enter both username and password.";
            model.Password = "";
            return View(model);
        }

        try
        {
            var (ok, token, message) = await _tokens.RequestTokenAsync(model.UserName, model.Password, ct);
            if (!ok || string.IsNullOrWhiteSpace(token))
            {
                model.ErrorMessage = message;
                model.Password = "";
                return View(model);
            }

            var displayName = model.UserName.Trim();
            var claims = new List<Claim>
            {
                new(ClaimTypes.Name, displayName),
                new(ClaimTypes.Role, "Admin"),
                new("JwtToken", token)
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