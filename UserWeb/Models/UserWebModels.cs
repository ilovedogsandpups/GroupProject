using System.ComponentModel.DataAnnotations;

namespace UserWeb.Models;

public class MemberDto
{
    public int Id { get; set; }
    public string? UserId { get; set; }
    public string? Name { get; set; }
    public string? Email { get; set; }
    public string? PhoneNumber { get; set; }
    public string? BirthDate { get; set; }
    public string? Tier { get; set; }
    public string? Image { get; set; }
    public string? ImageByte { get; set; }
    public string? AccountStatus { get; set; }
}

public class MemberDetailsDto
{
    public string? UserId { get; set; }
    public string? Name { get; set; }
    public string? Email { get; set; }
    public string? PhoneNumber { get; set; }
    public string? BirthDate { get; set; }
    public string? ReferralCode { get; set; }
    public string? ReferralBy { get; set; }
    public string? Tier { get; set; }
    public string? Image { get; set; }
    public string? ImageByte { get; set; }
    public string? AccountStatus { get; set; }
    public DateTime? RegisterTime { get; set; }
    public string? WalletId { get; set; }
    public double? Balance { get; set; }
    public double? TotalTopupAmount { get; set; }
    public int? Point { get; set; }
    public double? PointBonus { get; set; }
    public int? TotalStamp { get; set; }
    public string? Status { get; set; }
}

public class RewardDto
{
    public int Id { get; set; }
    public string? RewardId { get; set; }
    public string? Name { get; set; }
    public string? Image { get; set; }
    public string? ImageByte { get; set; }
    public string? Title { get; set; }
    public string? SubTitle { get; set; }
    public string? Type { get; set; }
    public int? Point { get; set; }
    public string? ShortTitle { get; set; }
    public string? Description { get; set; }
    public DateTime? ExpireDate { get; set; }
    public string? Status { get; set; }
    public string? Category { get; set; }
    public string? DiscountAmount { get; set; }
}

public class EmailLoginRequest
{
    public string Email { get; set; } = "";
    public string Password { get; set; } = "";
}

public class MemberEditRequest
{
    public string? PhoneNumber { get; set; }
    public string? UserName { get; set; }
    public string? Email { get; set; }
    public string? ImageByte { get; set; }
    public string? Birthday { get; set; }
}

public class HistoryItemViewModel
{
    public DateTime? Date { get; set; }
    public string Description { get; set; } = "Transaction";
    public string TypeLabel { get; set; } = "Activity";
    public int? Points { get; set; }
    public decimal? SubtotalAmount { get; set; }
    public decimal? DiscountAmount { get; set; }
    public decimal? Amount { get; set; }
    public string? PaymentMethod { get; set; }
    public string? Status { get; set; }
    public string? MerchantId { get; set; }
    public string? Reference { get; set; }
    public string? StaffName { get; set; }
}

public class LoginViewModel
{
    [Required(ErrorMessage = "Email is required.")]
    [EmailAddress(ErrorMessage = "Enter a valid email address.")]
    public string Email { get; set; } = "";

    [Required(ErrorMessage = "Password is required.")]
    [DataType(DataType.Password)]
    public string Password { get; set; } = "";

    public string? ErrorMessage { get; set; }
    public bool MissingCredentials { get; set; }
}

public class HomeViewModel
{
    public MemberDetailsDto? Member { get; set; }
    public List<HistoryItemViewModel> History { get; set; } = new();
    public List<RewardDto> Rewards { get; set; } = new();
    public string DisplayName { get; set; } = "Member";
    public string PhoneNumber { get; set; } = "";
    public string? ApiError { get; set; }
}

public class ProfileViewModel
{
    [Required(ErrorMessage = "Name is required.")]
    [StringLength(120)]
    public string UserName { get; set; } = "";

    [Required(ErrorMessage = "Email is required.")]
    [EmailAddress(ErrorMessage = "Enter a valid email address.")]
    public string Email { get; set; } = "";

    public string? Birthday { get; set; }
    public string PhoneNumber { get; set; } = "";
    public string? Tier { get; set; }
    public int Points { get; set; }
    public string? ApiError { get; set; }
}