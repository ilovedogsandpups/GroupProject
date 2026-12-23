using System.ComponentModel.DataAnnotations;

namespace AdminPortal.Models;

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
    public string? DescriptionIOS { get; set; }
    public string? TnC { get; set; }
    public DateTime? CreateDate { get; set; }
    public DateTime? ExpireDate { get; set; }
    public string? Status { get; set; }
    public string? Category { get; set; }
    public string? DiscountAmount { get; set; }
}

public class CreateRewardRequest
{
    public string? Name { get; set; }
    public string? Image { get; set; }
    public string? ImageByte { get; set; }
    public string? Title { get; set; }
    public string? SubTitle { get; set; }
    public int? Point { get; set; }
    public string? ShortTitle { get; set; }
    public string? Description { get; set; }
    public string? DescriptionIOS { get; set; }
    public string? Status { get; set; }
    public string? TnC { get; set; }
    public DateTime? CreateDate { get; set; }
    public DateTime? ExpireDate { get; set; }
    public string? Category { get; set; }
}

public class VoucherFormViewModel
{
    public int Id { get; set; }

    [Required(ErrorMessage = "Voucher name is required.")]
    [StringLength(120)]
    public string Name { get; set; } = "";

    public string? Description { get; set; }

    [Required(ErrorMessage = "Discount is required (e.g., 5 or RM5).")]
    [StringLength(40)]
    public string DiscountAmount { get; set; } = "";

    [Required(ErrorMessage = "Expiry date is required.")]
    public DateTime? ExpireDate { get; set; }

    public int? Point { get; set; }
    public string Status { get; set; } = "Active";
    public string? Image { get; set; }
    public string? TnC { get; set; }
}

public class RewardFormViewModel
{
    public int Id { get; set; }

    [Required(ErrorMessage = "Reward name is required.")]
    [StringLength(120)]
    public string Name { get; set; } = "";

    public string? Description { get; set; }

    [Required(ErrorMessage = "Points needed is required.")]
    [Range(0, 1000000, ErrorMessage = "Points needed must be 0 or higher.")]
    public int? Point { get; set; }

    public DateTime? ExpireDate { get; set; }
    public string Status { get; set; } = "Active";
    public string? Category { get; set; }
    public string? Image { get; set; }
    public string? TnC { get; set; }
}

public class RewardsIndexViewModel
{
    public string ActiveTab { get; set; } = "vouchers";
    public string? Search { get; set; }
    public string StatusFilter { get; set; } = "All";

    public List<RewardDto> Vouchers { get; set; } = new();
    public List<RewardDto> Rewards { get; set; } = new();

    public int TotalVouchers { get; set; }
    public int ActiveVouchers { get; set; }
    public int ExpiredVouchers { get; set; }
    public int TotalRewards { get; set; }

    public string? ApiError { get; set; }
    public bool MissingCredentials { get; set; }
}