<?php

declare(strict_types=1);

namespace App\Entity;

use Doctrine\ORM\Mapping as ORM;

#[ORM\Entity]
#[ORM\Table(name: 'matches')]
#[ORM\Index(name: 'status_created_at', columns: ['status', 'created_at'])]
class ChessMatch
{
    #[ORM\Id]
    #[ORM\Column(type: 'string', length: 32, options: ['fixed' => true])]
    public string $id = '';

    #[ORM\Column(type: 'string', length: 16)]
    public string $status = '';

    #[ORM\Column(type: 'string', length: 100, options: ['default' => 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1'])]
    public string $fen = '';

    #[ORM\Column(name: 'time_control_seconds', type: 'smallint', options: ['unsigned' => true])]
    public int $timeControlSeconds = 0;

    #[ORM\Column(name: 'creator_color', type: 'string', length: 5, columnDefinition: "ENUM('white', 'black') NOT NULL")]
    public string $creatorColor = '';

    #[ORM\Column(name: 'creator_token_hash', type: 'string', length: 64, options: ['fixed' => true])]
    public string $creatorTokenHash = '';

    #[ORM\Column(name: 'joiner_token_hash', type: 'string', length: 64, nullable: true, options: ['fixed' => true])]
    public ?string $joinerTokenHash = null;

    #[ORM\Column(name: 'created_at', type: 'datetime_immutable', columnDefinition: 'DATETIME(3) NOT NULL')]
    public ?\DateTimeImmutable $createdAt = null;

    #[ORM\Column(name: 'white_remaining_ms', type: 'integer', nullable: true, options: ['unsigned' => true])]
    public ?int $whiteRemainingMs = null;

    #[ORM\Column(name: 'black_remaining_ms', type: 'integer', nullable: true, options: ['unsigned' => true])]
    public ?int $blackRemainingMs = null;

    #[ORM\Column(name: 'turn_started_at', type: 'datetime_immutable', nullable: true, columnDefinition: 'DATETIME(3) DEFAULT NULL')]
    public ?\DateTimeImmutable $turnStartedAt = null;

    #[ORM\Column(name: 'result_winner_color', type: 'string', length: 5, nullable: true, columnDefinition: "ENUM('white', 'black') DEFAULT NULL")]
    public ?string $resultWinnerColor = null;

    #[ORM\Column(name: 'result_reason', type: 'string', length: 32, nullable: true)]
    public ?string $resultReason = null;

    #[ORM\Column(name: 'draw_offer_color', type: 'string', length: 5, nullable: true, columnDefinition: "ENUM('white', 'black') DEFAULT NULL")]
    public ?string $drawOfferColor = null;
}
