namespace AdminPortal.Models;

public class PointRecordDto
{
    public int Id { get; set; }
    public string? PointRecordId { get; set; }
    public int Point { get; set; }
    public string? MemberName { get; set; }
    public string? MemberPhone { get; set; }
    public DateTime? DateAssign { get; set; }
    public string? MerchantId { get; set; }
    public string? Description { get; set; }
    public string? StaffName { get; set; }
}

public class PointRecordsIndexViewModel
{
    public List<PointRecordDto> Records { get; set; } = new();
    public string? Search { get; set; }
    public int TotalRecords { get; set; }
    public int TotalPointsAwarded { get; set; }
    public int UniqueCustomers { get; set; }
    public string? ApiError { get; set; }
    public bool MissingCredentials { get; set; }
}