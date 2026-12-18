<?php

declare(strict_types=1);

namespace Chess\Game;

/**
 * One practice position.
 *
 * Training never opens a match and never starts a clock. Every answer comes
 * from Position: whose turn it is, where pieces may go, and whether the
 * position is already over.
 */
final class TrainingBoard
{
    private function __construct(
        private readonly Position $position,
        private readonly ?string $lastSan,
    ) {
    }

    public static function start(): self
    {
        return self::fromFen(Position::STARTING_FEN);
    }

    /** @throws \InvalidArgumentException when the FEN cannot be read */
    public static function fromFen(string $fen): self
    {
        return new self(Position::fromFen($fen), null);
    }

    public function fen(): string
    {
        return $this->position->fen;
    }

    public function sideToMove(): Color
    {
        return $this->position->sideToMove();
    }

    /**
     * @return array<string, list<string>>
     */
    public function legalDestinations(): array
    {
        if ($this->termination() !== null) {
            return [];
        }

        return $this->position->legalDestinations();
    }

    public function isCheck(): bool
    {
        return $this->position->isCheck();
    }

    public function termination(): ?GameTermination
    {
        return $this->position->termination();
    }

    /** SAN of the move that produced this position, absent at the start and after reset. */
    public function lastSan(): ?string
    {
        return $this->lastSan;
    }

    /**
     * The position after a legal move, or null when the move is rejected.
     * A rejection leaves this position as it was.
     */
    public function play(string $uci): ?self
    {
        if ($this->termination() !== null) {
            return null;
        }

        $move = UciMove::parse($uci);
        if ($move === null) {
            return null;
        }

        $played = $this->position->play($move);
        if ($played === null) {
            return null;
        }

        return new self($played->after, $played->san);
    }

    /** Starting position again. Orientation and mute live on the client. */
    public function reset(): self
    {
        return self::start();
    }

    /**
     * @return array{
     *     fen: string,
     *     sideToMove: string,
     *     legalDestinations: array<string, list<string>>,
     *     check: bool,
     *     termination: array{winner: string|null, reason: string}|null,
     *     san?: string
     * }
     */
    public function payload(): array
    {
        $termination = $this->termination();

        $payload = [
            'fen' => $this->fen(),
            'sideToMove' => $this->sideToMove()->value,
            'legalDestinations' => $this->legalDestinations(),
            'check' => $this->isCheck(),
            'termination' => $termination === null ? null : [
                'winner' => $termination->winner?->value,
                'reason' => $termination->reason->value,
            ],
        ];

        if ($this->lastSan !== null) {
            $payload['san'] = $this->lastSan;
        }

        return $payload;
    }
}
