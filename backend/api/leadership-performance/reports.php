<?php
// POST /api/leadership-performance/reports/generate — Generate a report
// GET /api/leadership-performance/reports — List reports
// GET /api/leadership-performance/reports/{id} — Get report details

declare(strict_types=1);

require_once __DIR__ . '/../../middleware/auth-middleware.php';
require_once __DIR__ . '/../../helpers/date_range.php';
require_once __DIR__ . '/../../helpers/validation.php';
require_once __DIR__ . '/../../config/database.php';

$admin = auth_required();
$method = $_SERVER['REQUEST_METHOD'];
$path = parse_url($_SERVER['REQUEST_URI'], PHP_URL_PATH);
$pathParts = explode('/', trim($path, '/'));

// Extract report ID if present
$reportId = null;
if (count($pathParts) >= 5 && is_numeric($pathParts[4])) {
    $reportId = (int) $pathParts[4];
}

if ($method === 'POST' && !$reportId && str_ends_with($path, '/generate')) {
    // Generate a new report
    require_fields(['report_type', 'title', 'date_from', 'date_to']);

    $reportType = sanitize_string(input('report_type'), 60);
    $title = sanitize_string(input('title'), 255);
    $dateFrom = sanitize_string(input('date_from'), 10);
    $dateTo = sanitize_string(input('date_to'), 10);
    $leaderId = input_int('leader_id');
    $provinceId = input_int('province_id');
    $districtId = input_int('district_id');
    $platform = sanitize_string(input('platform'), 40);
    $fileFormat = sanitize_string(input('file_format'), 20) ?: 'pdf';

    // Validate report type
    $validTypes = ['individual_leader', 'province', 'district', 'comparison', 'engagement', 'mention', 'sentiment', 'monthly', 'custom'];
    if (!in_array($reportType, $validTypes)) {
        error_response('Invalid report type', 422);
    }

    // Validate dates
    if (!preg_match('/^\d{4}-\d{2}-\d{2}$/', $dateFrom) || !preg_match('/^\d{4}-\d{2}-\d{2}$/', $dateTo)) {
        error_response('Invalid date format. Use YYYY-MM-DD', 422);
    }

    // Build filters JSON
    $filters = [
        'leader_id' => $leaderId,
        'province_id' => $provinceId,
        'district_id' => $districtId,
        'platform' => $platform
    ];

    // For now, we'll store the report metadata without actual file generation
    // File generation would require additional libraries (TCPDF for PDF, PhpSpreadsheet for Excel)
    $sql = "INSERT INTO leader_performance_reports
            (report_type, title, leader_id, province_id, district_id, date_range_start, date_range_end, filters, file_format, generated_by)
            VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
            RETURNING id";

    $stmt = db()->prepare($sql);
    $stmt->execute([
        $reportType,
        $title,
        $leaderId,
        $provinceId,
        $districtId,
        $dateFrom,
        $dateTo,
        json_encode($filters),
        $fileFormat,
        $admin['id']
    ]);

    $newReportId = (int) $stmt->fetchColumn();

    success_response('Report created', ['report_id' => $newReportId], 201);
}

if ($method === 'GET') {
    if ($reportId) {
        // Get specific report details
        $sql = "SELECT r.*, a.name as generated_by_name
                FROM leader_performance_reports r
                LEFT JOIN admins a ON r.generated_by = a.id
                WHERE r.id = ?";
        $stmt = db()->prepare($sql);
        $stmt->execute([$reportId]);
        $report = $stmt->fetch();

        if (!$report) {
            error_response('Report not found', 404);
        }

        success_response('Report retrieved', ['report' => $report]);
    } else {
        // List reports with pagination
        $reportType = sanitize_string(input('report_type'), 60);
        $leaderId = input_int('leader_id');
        $provinceId = input_int('province_id');
        $districtId = input_int('district_id');

        $conditions = ['1=1'];
        $params = [];

        if ($reportType) {
            $conditions[] = 'report_type = ?';
            $params[] = $reportType;
        }

        if ($leaderId) {
            $conditions[] = 'leader_id = ?';
            $params[] = $leaderId;
        }

        if ($provinceId) {
            $conditions[] = 'province_id = ?';
            $params[] = $provinceId;
        }

        if ($districtId) {
            $conditions[] = 'district_id = ?';
            $params[] = $districtId;
        }

        $whereClause = implode(' AND ', $conditions);

        [$page, $limit, $offset] = pagination_params();

        $sql = "SELECT r.*, a.name as generated_by_name
                FROM leader_performance_reports r
                LEFT JOIN admins a ON r.generated_by = a.id
                WHERE $whereClause
                ORDER BY r.generated_at DESC
                LIMIT ? OFFSET ?";

        $stmt = db()->prepare($sql);
        $stmt->execute([...$params, $limit, $offset]);
        $reports = $stmt->fetchAll();

        // Get total count
        $countSql = "SELECT COUNT(*) FROM leader_performance_reports WHERE $whereClause";
        $countStmt = db()->prepare($countSql);
        $countStmt->execute($params);
        $total = (int) $countStmt->fetchColumn();

        success_response('Reports retrieved', [
            'reports' => $reports,
            'total' => $total,
            'page' => $page,
            'limit' => $limit
        ]);
    }
}

error_response('Method not allowed', 405);
