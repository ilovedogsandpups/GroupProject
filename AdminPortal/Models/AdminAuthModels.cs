using System.ComponentModel.DataAnnotations;

namespace AdminPortal.Models;

public class AdminUserDto
{
    public int UserId { get; set; }
    public string? UserName { get; set; }
    public string? Password { get; set; }
}

public class AdminLoginViewModel
{
    [Required(ErrorMessage = "Username is required.")]
    public string UserName { get; set; } = "";

    [Required(ErrorMessage = "Password is required.")]
    [DataType(DataType.Password)]
    public string Password { get; set; } = "";

    public string? ReturnUrl { get; set; }
    public string? ErrorMessage { get; set; }
    public bool MissingCredentials { get; set; }
}