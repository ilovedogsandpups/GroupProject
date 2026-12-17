using System.ComponentModel.DataAnnotations;

namespace AdminPortal.Models;

public class MemberDto
{
    public int Id { get; set; }
    public string? UserId { get; set; }
    public string? Name { get; set; }
    public string? Email { get; set; }
    public string? PhoneNumber { get; set; }
    public string? BirthDate { get; set; }
    public string? ReferralCode { get; set; }
    public string? ReferralBy { get; set; }
    public string? Password { get; set; }
    public string? Tier { get; set; }
    public string? Image { get; set; }
    public string? ImageByte { get; set; }
    public string? FirstLogin { get; set; }
    public string? EmailSubcribe { get; set; }
    public string? NotificationStatus { get; set; }
    public string? AccountStatus { get; set; }
    public DateTime? RegisterTime { get; set; }
    public string? DeviceId { get; set; }
    public string? DeliveryStatus { get; set; }
    public bool? EmailVerified { get; set; }
    public bool? PhoneVerified { get; set; }
}

public class NewMemberRequest
{
    public int Id { get; set; }
    public string? Name { get; set; }
    public string? Email { get; set; }
    public string? PhoneNumber { get; set; }
    public string? BirthDate { get; set; }
    public string? ReferralBy { get; set; }
    public string? Password { get; set; }
    public string? Tier { get; set; }
    public string? Image { get; set; }
    public string? ImageByte { get; set; }
    public string? EmailSubcribe { get; set; }
    public string? NotificationStatus { get; set; }
    public string? AccountStatus { get; set; }
    public string? DeviceId { get; set; }
}

public class MemberParamRequest
{
    public int Id { get; set; }
    public string? UserId { get; set; }
    public string? Name { get; set; }
    public string? Email { get; set; }
    public string? PhoneNumber { get; set; }
    public string? BirthDate { get; set; }
    public string? ReferralCode { get; set; }
    public string? ReferralBy { get; set; }
    public string? Password { get; set; }
    public string? Tier { get; set; }
    public string? Image { get; set; }
    public string? ImageByte { get; set; }
    public string? FirstLogin { get; set; }
    public string? EmailSubcribe { get; set; }
    public string? NotificationStatus { get; set; }
    public string? AccountStatus { get; set; }
    public DateTime RegisterTime { get; set; }
    public string? DeviceId { get; set; }
}

public class MemberFormViewModel
{
    public int Id { get; set; }

    [Required(ErrorMessage = "Member name is required.")]
    [StringLength(120)]
    public string Name { get; set; } = "";

    [Required(ErrorMessage = "Email is required.")]
    [EmailAddress(ErrorMessage = "Enter a valid email address.")]
    public string Email { get; set; } = "";

    [Required(ErrorMessage = "Phone number is required.")]
    [StringLength(30)]
    public string PhoneNumber { get; set; } = "";

    public string? BirthDate { get; set; }
    public string Tier { get; set; } = "Member";
    public string AccountStatus { get; set; } = "Active";
    public string? Password { get; set; }
}

public class MembersIndexViewModel
{
    public List<MemberDto> Members { get; set; } = new();
    public string? Search { get; set; }
    public string StatusFilter { get; set; } = "All";
    public int TotalCount { get; set; }
    public int ActiveCount { get; set; }
    public int InactiveCount { get; set; }
    public string? ApiError { get; set; }
    public bool MissingCredentials { get; set; }
}