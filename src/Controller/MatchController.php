<?php

declare(strict_types=1);

namespace App\Controller;

use App\Http\JoinerCookies;
use App\Http\Json;
use App\Http\RequestInput;
use Chess\Game\ActionRejected;
use Chess\Game\ActionRejection;
use Chess\Game\Challenges;
use Chess\Game\Draws;
use Chess\Game\GameMatch;
use Chess\Game\MatchClock;
use Chess\Game\MatchLinkFactory;
use Chess\Game\MatchSnapshot;
use Chess\Game\MoveRejected;
use Chess\Game\MoveRejection;
use Chess\Game\Moves;
use Chess\Game\PublicMatchState;
use Chess\Game\Resignations;
use Chess\Game\Role;
use Chess\Game\Seat;
use Chess\Game\Seating;
use Chess\Game\UciMove;
use Symfony\Bundle\FrameworkBundle\Controller\AbstractController;
use Symfony\Component\HttpFoundation\Request;
use Symfony\Component\HttpFoundation\Response;
use Symfony\Component\Routing\Attribute\Route;

final class MatchController extends AbstractController
{
    public function __construct(
        private readonly Challenges $challenges,
        private readonly Seating $seating,
        private readonly Moves $moves,
        private readonly Resignations $resignations,
        private readonly Draws $draws,
        private readonly MatchClock $matchClock,
        private readonly MatchLinkFactory $linkFactory,
    ) {
    }

    #[Route('/game/{matchId}', name: 'game_show', methods: ['GET'])]
    public function show(Request $request, string $matchId): Response
    {
        $match = $this->challenges->find($matchId);
        if ($match === null) {
            return $this->render('not-found.html.twig', [
                'title' => 'Game not found',
                'bodyClass' => '',
            ], new Response(status: 404));
        }

        $creatorToken = RequestInput::queryParam($request, 'token');
        $seat = $this->seating->resolve($match, $creatorToken, JoinerCookies::read($request, $match->id));
        $links = $this->linkFactory->forRequestBaseUrl($request->getSchemeAndHttpHost());

        $response = $this->render('game.html.twig', [
            'title' => 'Chess challenge',
            'bodyClass' => 'game-page',
            'match' => $seat->match,
            'role' => $seat->role,
            'playUrl' => $links->playUrl($match->id),
            'creatorUrl' => $seat->role === Role::Creator && $creatorToken !== null
                ? $links->creatorUrl($match->id, $creatorToken)
                : null,
        ]);

        return JoinerCookies::attach($response, $request, $match->id, $seat->issuedJoinerToken);
    }

    #[Route('/api/matches/{matchId}/join', name: 'match_join', methods: ['POST'])]
    public function join(Request $request, string $matchId): Response
    {
        $match = $this->challenges->find($matchId);
        if ($match === null) {
            return Json::payload(['error' => 'match_not_found'], 404);
        }

        $seat = $this->seating->claim(
            $match,
            RequestInput::queryParam($request, 'token'),
            JoinerCookies::read($request, $match->id),
        );

        $response = Json::payload([
            'role' => $seat->role->value,
            'status' => $seat->match->status->value,
        ]);

        return JoinerCookies::attach($response, $request, $match->id, $seat->issuedJoinerToken);
    }

    #[Route('/api/matches/{matchId}', name: 'match_state', methods: ['GET'])]
    public function state(Request $request, string $matchId): Response
    {
        $snapshot = $this->challenges->snapshot($matchId);
        if ($snapshot === null) {
            return Json::payload(['error' => 'match_not_found'], 404);
        }

        return $this->stateResponse($request, $snapshot, $this->roleFor($request, $snapshot->match));
    }

    #[Route('/api/matches/{matchId}/moves', name: 'match_move', methods: ['POST'])]
    public function submitMove(Request $request, string $matchId): Response
    {
        $match = $this->challenges->find($matchId);
        if ($match === null) {
            return Json::payload(['error' => 'match_not_found'], 404);
        }

        $move = UciMove::parse(RequestInput::bodyParam($request, 'uci'));
        if ($move === null) {
            return $this->rejection(MoveRejection::MalformedMove);
        }

        $role = $this->roleFor($request, $match);

        try {
            $snapshot = $this->moves->submit($match, $role, $move);
        } catch (MoveRejected $rejected) {
            return $this->rejection($rejected->reason);
        }

        return $this->stateResponse($request, $snapshot, $role);
    }

    #[Route('/api/matches/{matchId}/resign', name: 'match_resign', methods: ['POST'])]
    public function resign(Request $request, string $matchId): Response
    {
        $match = $this->challenges->find($matchId);
        if ($match === null) {
            return Json::payload(['error' => 'match_not_found'], 404);
        }

        $role = $this->roleFor($request, $match);

        try {
            $snapshot = $this->resignations->resign($match, $role);
        } catch (ActionRejected $rejected) {
            return $this->actionRejection($rejected->reason);
        }

        return $this->stateResponse($request, $snapshot, $role);
    }

    #[Route('/api/matches/{matchId}/draw', name: 'match_draw', methods: ['POST'])]
    public function draw(Request $request, string $matchId): Response
    {
        $match = $this->challenges->find($matchId);
        if ($match === null) {
            return Json::payload(['error' => 'match_not_found'], 404);
        }

        $role = $this->roleFor($request, $match);

        try {
            $snapshot = match (RequestInput::bodyParam($request, 'action')) {
                'offer' => $this->draws->offer($match, $role),
                'accept' => $this->draws->accept($match, $role),
                'decline' => $this->draws->decline($match, $role),
                default => throw ActionRejected::because(ActionRejection::MalformedAction),
            };
        } catch (ActionRejected $rejected) {
            return $this->actionRejection($rejected->reason);
        }

        return $this->stateResponse($request, $snapshot, $role);
    }

    private function roleFor(Request $request, GameMatch $match): Role
    {
        return $this->seating->resolve(
            $match,
            RequestInput::queryParam($request, 'token'),
            JoinerCookies::read($request, $match->id),
        )->role;
    }

    private function stateResponse(Request $request, MatchSnapshot $snapshot, Role $role): Response
    {
        return Json::payload(PublicMatchState::forRole(
            $snapshot,
            $role,
            $this->matchClock,
            $this->challenges->drawEventsFor($snapshot->match->id),
            max(0, (int) (RequestInput::queryParam($request, 'since') ?? 0)),
            max(0, (int) (RequestInput::queryParam($request, 'sinceDraw') ?? 0)),
        ));
    }

    private function rejection(MoveRejection $reason): Response
    {
        return Json::payload(
            ['error' => $reason->value, 'message' => $reason->message()],
            self::statusFor($reason),
        );
    }

    private function actionRejection(ActionRejection $reason): Response
    {
        return Json::payload(
            ['error' => $reason->value, 'message' => $reason->message()],
            self::statusForAction($reason),
        );
    }

    private static function statusFor(MoveRejection $reason): int
    {
        return match ($reason) {
            MoveRejection::MatchNotFound => 404,
            MoveRejection::NotAPlayer => 403,
            MoveRejection::MatchNotStarted, MoveRejection::MatchFinished, MoveRejection::NotYourTurn, MoveRejection::DrawOfferPending => 409,
            MoveRejection::MalformedMove, MoveRejection::IllegalMove => 422,
        };
    }

    private static function statusForAction(ActionRejection $reason): int
    {
        return match ($reason) {
            ActionRejection::MatchNotFound => 404,
            ActionRejection::NotAPlayer => 403,
            ActionRejection::MatchNotStarted, ActionRejection::MatchFinished, ActionRejection::NoDrawOffer, ActionRejection::OwnDrawOffer, ActionRejection::DrawAlreadyOffered, ActionRejection::DrawOfferedThisTurn => 409,
            ActionRejection::MalformedAction => 422,
        };
    }
}
